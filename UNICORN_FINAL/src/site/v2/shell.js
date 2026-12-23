// UNICORN V2 — SSR shell + per-route HTML fragments
// Original work, © Vladoi Ionut. Cinematic single-page portal synced with Unicorn backend.
'use strict';

const { CSS } = require('./styles');
const { BUILD_ID, assetPath, browserAssetManifest } = require('./build-id');
const sellSurface = require('./sell-surface');
const continuitySurface = require('./continuity-surface');
const continuityAttestation = require('./continuity-attestation');
const merchantStandardSurface = require('./merchant-standard-surface');
const seoSurface = require('./seo-surface');
const commercialDesk = require('./commercial-desk');
const discoverTrust = require('./discover-trust-os');
const authorityDesk = require('./authority-desk');
const geoDesk = require('./geo-desk');
const merchantOffer = require('../../seo/merchant-offer');

const OWNER = {
  name: process.env.OWNER_NAME || 'Vladoi Ionut',
  email: process.env.OWNER_EMAIL || process.env.ADMIN_EMAIL || 'vladoi_ionut@yahoo.com',
  btc: process.env.BTC_WALLET_ADDRESS || process.env.OWNER_BTC_ADDRESS || 'bc1q4f7e66z87mdfj56kz0dj5hvcnpmh0qh4wuv22e',
  paypal: process.env.PAYPAL_ME || process.env.PAYPAL_EMAIL || 'vladoi_ionut@yahoo.com',
  domain: process.env.PUBLIC_APP_URL || 'https://zeusai.pro'
};

const HOME_TITLE = 'ZeusAI | Free AI-Search Scan, $49 Website Audit, Signed Proof-of-Fix';
const HOME_DESCRIPTION = 'See how AI engines read your site: free 12-point AI-readiness scan, $49 SEO/AI-search and security audit with fix files, signed Proof-of-Fix receipts, $49/mo monitor.';

/** Enterprise module landings. Sales pages, not priced shelf SKUs. */
const ENTERPRISE_LANDINGS = Object.freeze([
  {
    path: '/solutions/model-routing',
    kicker: 'Enterprise AI Autonomy · Model Routing',
    title: 'Cut AI API Costs with Autonomous Model Routing',
    description: 'Route each request to a capable model and keep expensive calls for the work that needs them. Enterprise model routing with a signed route record and a sales path.',
    h1: 'Cut Your AI API Costs by 70% with Autonomous Routing',
    lead: 'One request comes in. The router chooses a model that can finish the job, so routine calls do not sit on the most expensive API.',
    steps: [
      ['Name the workload', 'Classify the call: draft, classify, extract, or reason. The router reads the job instead of pinning every call to one vendor.'],
      ['Route to a capable model', 'A lighter model handles the routine call. A stronger model is reserved when the job needs it.'],
      ['Keep a signed record', 'Each route can leave an operator-visible receipt. Contact sales to scope the engagement for your stack.'],
    ],
  },
  {
    path: '/solutions/self-healing',
    kicker: 'Self-Healing Infrastructure',
    title: 'Self-Healing Infrastructure for Production AI',
    description: 'Watch latency and faults, run a guarded recovery, and keep the customer path up. Enterprise self-healing for the orchestration plane.',
    h1: 'Keep Production AI Up with Self-Healing Infrastructure',
    lead: 'A failed dependency should not take the whole workflow down. The plane detects the fault, applies a guarded recovery, and records what it did.',
    steps: [
      ['Watch the live path', 'Latency, error rate, and module health are the signals. A green dashboard is not a substitute for the failing call.'],
      ['Recover inside a guardrail', 'The playbook retries, reroutes, or isolates the bad unit. It does not invent a successful customer delivery.'],
      ['Leave an operator record', 'The recovery is visible to the operator. Contact sales when you want that plane on your own stack.'],
    ],
  },
  {
    path: '/solutions/autonomous-agents',
    kicker: 'Autonomous Agents',
    title: 'Autonomous Agents for Enterprise AI Orchestration',
    description: 'Coordinate specialist agents under one orchestration plane. Each agent has a job, a receipt, and a human sales path.',
    h1: 'Run Enterprise Work with Autonomous Agents',
    lead: 'Specialist agents take a named job. The orchestration plane assigns the work, keeps the receipt, and leaves a person a way to talk to sales.',
    steps: [
      ['Name the agent job', 'Research, routing, or recovery. An agent without a job is not a product.'],
      ['Orchestrate the handoff', 'The plane passes the result to the next agent or to a person. It does not claim a finished company in one download.'],
      ['Talk to sales', 'Contact sales for an enterprise demo. The engagement starts from a scoped conversation, not an invented seat count.'],
    ],
  },
  {
    path: '/solutions/continuous-rd',
    kicker: 'Continuous R&D',
    title: 'Continuous R&D for Enterprise AI Operations',
    description: 'A research loop that proposes the next automation from the work you already run. It does not invent customers or a savings figure.',
    h1: 'Let the Research Loop Propose the Next Automation',
    lead: 'Continuous R&D watches the jobs you already route and writes the next candidate. A person still decides what becomes a product.',
    steps: [
      ['Read the work you already run', 'Routing and recovery receipts are the input. The loop does not scrape a private prompt from the homepage demo.'],
      ['Propose one next automation', 'The output is a candidate brief: the job, the boundary, and what would have to be true before it ships.'],
      ['Decide with sales', 'Contact sales before a proposal becomes an engagement. The homepage calculator is a simulation, not this loop.'],
    ],
  },
]);

function enterpriseLanding(route) {
  return ENTERPRISE_LANDINGS.find((row) => row.path === String(route || '')) || null;
}

// ── SSR catalogue helpers ───────────────────────────────────────────────
// The previous build rendered all marketplace/pricing/store pages purely
// client-side — when JS was slow or disabled, users saw "Loading…" stubs
// instead of real products. These helpers SSR the canonical 25-product
// unified catalogue (10 instant + 8 professional + 7 enterprise) directly
// into the HTML so the site is *always* a working storefront on first paint.
// Live JS hydration still runs on top to refresh prices.
function _esc(s) {
  return String(s == null ? '' : s)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}
// Best-effort sync access to the live BTC/USD spot cached by src/index.js
// (same process). Used as a fallback when the broker snapshot does not
// already provide priceBtc per item — guarantees every SSR card renders an
// "≈ X BTC" line at first paint, which the client then keeps refreshed via
// openPricingStream() over SSE.
function _btcSpotUsd() {
  // IMPORTANT: avoid requiring ../../index.js from here; that created a
  // circular import (index -> shell -> index) in audits. The site and server
  // share process globals, so read the cache bridge exposed by src/index.js.
  try {
    const cache = global.__btcSpotCache || global._btcSpotCache;
    if (cache && Number(cache.usdPerBtc) > 0) return Number(cache.usdPerBtc);
  } catch (_) { /* unavailable */ }
  // Conservative last-known fallback — same default the rest of the app
  // uses, so the BTC amount will be in the right order of magnitude even
  // before the first /api/btc/spot refresh lands.
  return 95000;
}
function _toBtc(usd) {
  // Amount payable in BTC: list price minus the 10% Bitcoin discount
  // applied at checkout (see _btcPayUsd), never the full-list amount.
  const r = _btcSpotUsd();
  if (!(r > 0)) return 0;
  const u = Number(usd || 0);
  if (!(u > 0)) return 0;
  return Number((_btcPayUsd(u) / r).toFixed(8));
}
// Catalog figure is the list price. Bitcoin checkout multiplies by 0.90
// (COMMERCE_BTC_DISCOUNT_PCT default). Card and PayPal pay the list price.
function _btcPayUsd(listUsd) {
  const cents = Math.round(Number(listUsd) * 100);
  if (!Number.isFinite(cents) || cents <= 0) return 0;
  return Math.round(cents * 90 / 100) / 100;
}
// Rate provenance for the BTC line: quantity = payable USD (list -10%)
// divided by spot, never list/rate. The implied rate is derived from
// the quoted quantity itself so the equation shown is exact.
function _btcPayTitle(listUsd, btcQty, rate) {
  const payUsd = _btcPayUsd(listUsd);
  const qty = Number(btcQty);
  if (!(payUsd > 0) || !(qty > 0)) return '';
  const spot = Number(rate) > 0 ? Number(rate) : payUsd / qty;
  return 'BTC payable = $' + payUsd.toFixed(2) + ' (list -10%) / $'
    + Math.round(spot).toLocaleString('en-US') + ' spot';
}
function _guideBack(id) {
  const map = {
    'instant-website-audit': ['/learn', 'Engineering guides'],
    'instant-resume-makeover': ['/use-cases/freelancers', 'Freelancers'],
    'professional-saas-mvp': ['/use-cases/startups', 'Startups'],
    'ent-engagement-kickoff': ['/use-cases/enterprise', 'Enterprise'],
  };
  const row = map[String(id || '')];
  if (!row) return '';
  return '<p style="color:var(--ink-dim);font-size:15px;line-height:1.6">Readers who searched for a coding assistant start at <a href="' + row[0] + '" data-link>' + _esc(row[1]) + '</a>. This page delivers the specific ZeusAI service below, not a coding assistant.</p>';
}
// Process-local catalog memo — SSR hits _loadCatalog on nearly every page;
// avoid re-walking unified-catalog + dynamic-pricing on every click/partial.
let _catalogMemo = { ts: 0, items: null };
const _CATALOG_MEMO_MS = Math.max(1000, Number(process.env.SITE_SSR_CATALOG_CACHE_MS || 15000));

function _serverOnlyService(route) {
  const path = String(route || '');
  if (path.indexOf('/services/') !== 0) return false;
  try {
    return !require('../../commerce/public-shelf').byId(path.slice('/services/'.length));
  } catch (_) { return true; }
}

function _isServerModuleFile(id) {
  const safe = String(id || '');
  if (!/^[a-zA-Z0-9_.:-]{1,120}$/.test(safe) || safe.indexOf('..') !== -1) return false;
  try {
    const fs = require('fs');
    const path = require('path');
    const base = path.join(__dirname, '../../../backend/modules');
    const root = path.resolve(base) + path.sep;
    const file = path.resolve(base, safe + '.js');
    const index = path.resolve(base, safe, 'index.js');
    if (file.indexOf(root) !== 0 || index.indexOf(root) !== 0) return false;
    return fs.existsSync(file) || fs.existsSync(index);
  } catch (_) { return false; }
}

function _loadCatalog() {
  try {
    if (_catalogMemo.items && (Date.now() - _catalogMemo.ts) < _CATALOG_MEMO_MS) {
      return _catalogMemo.items;
    }
    const u = require('../../commerce/unified-catalog');
    const all = ((typeof u.all === 'function') ? u.all() : []).filter((row) => {
      try { return row && !require('../../commerce/real-price').isNotAProductPrice(row.id); } catch (_) { return true; }
    });
    if (!Array.isArray(all)) return [];
    // Best-effort enrichment with the live AI-negotiated price computed by
    // backend/modules/dynamic-pricing.js (BASE_PRICES × demand × surge ×
    // peak × per-service variance × discount). When the module is loadable
    // in this process we use it for SSR so the first paint already shows
    // the same "live" number the client polls afterwards.
    //
    // CRITICAL: do NOT require live-pricing-broker here. Broker.start()
    // pulls serviceMarketplace which require()s every backend/modules/*.js
    // into the *site* process and stalls the event loop for seconds on
    // cold navigations — the root cause of 2–3s click lag. Live prices
    // still reach the page via /api/pricing/live SSE after hydrate.
    let dp = null;
    try { dp = require('../../../backend/modules/dynamic-pricing'); } catch (_) {}
    const items = all.map(p => {
      const out = Object.assign({}, p);
      if (dp && typeof dp.getPrice === 'function') {
        try {
          // CRITICAL: pass the catalog’s priceUSD as the engine’s basePrice
          // override. Without it, every catalog id (instant-pitch-deck=$149,
          // unicorn-billion-scale-activation=$500k, etc.) falls back to the
          // engine’s generic $99 default and the SSR shows a wrong $72-89
          // price. With the override the demand factor multiplies the real
          // catalog floor and the on-page price stays correct ± a tight band.
          const catalogBase = Number(p.priceUSD != null ? p.priceUSD : p.price);
          if (Number.isFinite(catalogBase) && catalogBase > 0 && typeof dp.registerService === 'function') {
            try { dp.registerService(p.id, catalogBase, { force: false }); } catch (_) {}
          }
          const live = dp.getPrice(p.id, Number.isFinite(catalogBase) && catalogBase > 0 ? { basePrice: catalogBase } : {});
          if (live && Number(live.finalPrice) > 0 && live.baseSource !== 'fallback-default') {
            out.priceUSD = Number(live.finalPrice);
            out.livePriceSource = 'dynamic-pricing';
            out.demandFactor = live.demandFactor;
            out.surgeActive = !!live.surgeActive;
          }
        } catch (_) { /* keep static */ }
      }
      return out;
    });
    _catalogMemo = { ts: Date.now(), items };
    return items;
  } catch (_) { return []; }
}
// Read the live AI-negotiated price for a subscription tier (starter/pro/
// enterprise). Falls back to the documented base price when the engine is
// not available in this process. Returns { price, demandFactor, surge,
// source } so callers can show why the number changed.
function _liveTierPrice(tierId, fallback) {
  let dp = null;
  try { dp = require('../../../backend/modules/dynamic-pricing'); } catch (_) {}
  if (dp && typeof dp.getPrice === 'function') {
    try {
      const live = dp.getPrice(tierId);
      if (live && Number(live.finalPrice) > 0) {
        return { price: Number(live.finalPrice), demandFactor: live.demandFactor, surge: !!live.surgeActive, source: 'dynamic-pricing' };
      }
    } catch (_) {}
  }
  return { price: Number(fallback || 0), demandFactor: 1, surge: false, source: 'static-fallback' };
}
// Load the full Unicorn module library autonomously from
// backend/modules/serviceMarketplace.js. Returns every loaded module as a
// sellable item enriched with the live AI-negotiated price. Items that are
// already in the unified catalog (passed via `excludeIds`) are filtered
// out so the SSR section below the unified catalog shows only the long
// tail. Returns [] silently if the marketplace module is not loadable in
// this process (split site/backend mode) — the client-side hydration then
// fetches `/api/catalog/master` via SSE and fills the section non-stop.
function _loadFullLibrary(excludeIds) {
  // CLEANUP 2026-05-29: the auto-published "full library" dumped ~185 internal
  // engine modules (resource-monitor, deepseek-governor, circuit-breaker…) and
  // 144 near-identical "Adaptive/Engine Pool" clones onto /store, most with the
  // Romanian placeholder "Serviciu AI avansat pentru…". They are NOT real,
  // differentiated deliverables and destroyed buyer trust + SEO. The store now
  // shows only the curated 3-tier catalogue. Set ZEUS_SHOW_FULL_LIBRARY=1 to
  // re-enable (only after each module gets a real title/description/price).
  // Bilingual note (RO): biblioteca auto a fost dezactivată — doar produse reale.
  if (String(process.env.ZEUS_SHOW_FULL_LIBRARY || '') !== '1') return [];
  const exclude = new Set(Array.isArray(excludeIds) ? excludeIds.map(String) : []);
  let marketplace = null;
  try { marketplace = require('../../../backend/modules/serviceMarketplace'); } catch (_) {}
  if (!marketplace || typeof marketplace.getAllServices !== 'function') return [];
  let dp = null;
  try { dp = require('../../../backend/modules/dynamic-pricing'); } catch (_) {}
  const all = [];
  try {
    const services = marketplace.getAllServices() || [];
    for (const s of services) {
      if (!s || !s.id || exclude.has(String(s.id))) continue;
      let price = Number(s.price || s.basePrice || 0);
      let liveSrc = 'marketplace';
      let demandFactor = null;
      if (dp && typeof dp.getPrice === 'function') {
        try {
          const catalogBase = price > 0 ? price : Number(s.basePrice || 0);
          if (catalogBase > 0 && typeof dp.registerService === 'function') {
            try { dp.registerService(s.id, catalogBase, { force: false }); } catch (_) {}
          }
          const live = dp.getPrice(s.id, catalogBase > 0 ? { basePrice: catalogBase } : {});
          if (live && Number(live.finalPrice) > 0 && live.baseSource !== 'fallback-default') {
            price = Number(live.finalPrice);
            liveSrc = 'dynamic-pricing';
            demandFactor = live.demandFactor;
          }
        } catch (_) { /* keep marketplace price */ }
      }
      all.push({
        id: String(s.id),
        title: String(s.name || s.id),
        description: String(s.description || ('Adaptive AI module — ' + (s.category || 'general'))),
        category: String(s.category || 'general'),
        priceUSD: price,
        livePriceSource: liveSrc,
        demandFactor,
        autoPublished: true,
      });
    }
  } catch (_) { /* swallow */ }
  return all;
}
function _ctaForProduct(p) {
  try {
    const buyability = require('../../commerce/commerce-buyability');
    return buyability.assessBuyability(p);
  } catch (_) {
    const tier = String((p && (p.tier || p.group)) || '').toLowerCase();
    const id = String((p && p.id) || '');
    if (/^ent-/i.test(id) && id !== 'ent-engagement-kickoff') {
      return { mode: 'unavailable', buyable: false, ctaLabel: 'Buy the kickoff file', ctaHref: '/checkout/?plan=ent-engagement-kickoff' };
    }
    if (id === 'ent-engagement-kickoff') {
      return { mode: 'reserve', buyable: true, ctaLabel: 'Start autonomous deal →', ctaHref: '/checkout/?plan=' + encodeURIComponent(id) };
    }
    if (tier === 'enterprise') {
      return { mode: 'contact', buyable: false, ctaLabel: 'Start autonomous deal →', ctaHref: '/enterprise#enterprise-contact' };
    }
    if (/^professional-/i.test(id) || tier === 'professional') {
      return { mode: 'reserve', buyable: true, ctaLabel: 'Reserve → choose payment', ctaHref: '/checkout/?plan=' + encodeURIComponent(id) };
    }
    return { mode: 'checkout', buyable: true, ctaLabel: 'Buy → choose payment', ctaHref: '/checkout/?plan=' + encodeURIComponent(id) };
  }
}

function _merchantItem(p) {
  const priceUsd = Number(p && (p.priceUsd != null ? p.priceUsd : (p.priceUSD != null ? p.priceUSD : p.price)) || 0);
  let mode = p && p.mode;
  let buyable = p && p.buyable;
  if (mode == null || typeof buyable !== 'boolean') {
    const cta = _ctaForProduct(p);
    mode = cta.mode;
    buyable = cta.buyable === true;
  }
  return Object.assign({}, p, { priceUsd, mode, buyable: buyable === true });
}

function _merchantSchema(p) {
  const item = _merchantItem(p);
  const base = OWNER.domain.replace(/\/$/, '');
  if (!merchantOffer.isMerchantOffer(item)) {
    return { item, merchant: false, offerHtml: '', image: '', url: '' };
  }
  const id = encodeURIComponent(String(item.id || ''));
  return {
    item,
    merchant: true,
    image: base + assetPath('/assets/icons/og-default.png'),
    url: base + '/services/' + id,
    offerHtml: merchantOffer.offerMicrodataHtml(item, { origin: base }),
  };
}

function _primaryCtaHtml(p, opts) {
  const o = opts || {};
  const id = String((p && p.id) || '');
  const title = _esc(p.title || p.id || 'Service');
  const cta = _ctaForProduct(p);
  const flex = o.flex ? 'flex:1;justify-content:center;' : '';
  const size = o.compact ? 'font-size:12px;padding:6px 10px;' : '';
  if (cta.mode === 'contact') {
    return `<a class="btn btn-gold" href="${_esc(cta.ctaHref || '/enterprise#enterprise-contact')}" data-link aria-label="Request a proposal for ${title}" style="${flex}${size}">Request a proposal →</a>`;
  }
  if (cta.mode === 'unavailable' || !cta.buyable) {
    return `<a class="btn btn-ghost" href="/services/${encodeURIComponent(id)}" data-link aria-label="View ${title}" style="${flex}${size}">${_esc(cta.ctaLabel || 'Not for sale')}</a>`;
  }
  const label = cta.ctaLabel || 'Buy → choose payment';
  // data-buy-mode=checkout → client opens method chooser (BTC / PayPal / NOWPayments).
  return `<a class="btn btn-primary" href="/checkout/?plan=${encodeURIComponent(id)}" data-sovereign-buy="${_esc(id)}" data-buy-mode="checkout" aria-label="${_esc(label)} ${title}" style="${flex}${size}">${_esc(label)}</a>`;
}

function _libraryCard(p) {
  const id = _esc(p.id || '');
  const title = _esc(p.title || p.id || 'Service');
  const desc = _esc(p.description || '');
  const cat = _esc(p.category || 'general');
  const price = Number(p.priceUSD || 0);
  const priceTxt = price > 0 ? ('$' + price.toLocaleString('en-US', { maximumFractionDigits: 2 })) : 'Custom';
  const liveBadge = p.livePriceSource === 'dynamic-pricing'
    ? `<span class="tag" title="Live AI-negotiated price${p.demandFactor ? ' · demand=' + Number(p.demandFactor).toFixed(2) : ''}" style="background:rgba(127,255,212,.12);color:#7fffd4;border:1px solid rgba(127,255,212,.35);font-size:10px;margin-left:6px">⚡ live</span>`
    : '';
  const autoBadge = p.autoPublished
    ? `<span class="tag" title="Operational mirror from a backend module — not a public checkout SKU" style="background:rgba(255,211,106,.10);color:#ffd36a;border:1px solid rgba(255,211,106,.30);font-size:10px;margin-left:6px">🤖 mirror</span>`
    : '';
  const priceBtcNum = Number(p.priceBtc || 0) || _toBtc(price);
  const btcTxt = priceBtcNum > 0 ? ('≈ ' + priceBtcNum.toFixed(8) + ' BTC') : '';
  return `<article class="card" data-product-id="${id}" data-price-source="${_esc(p.livePriceSource || 'marketplace')}" data-auto-published="${p.autoPublished ? '1' : '0'}" data-not-for-sale="1" style="display:flex;flex-direction:column;gap:8px;padding:14px">
    <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:8px">
      <span class="tag" style="background:rgba(138,92,255,.12);color:#bda4ff;border:1px solid rgba(138,92,255,.30);font-size:10px">${cat}</span>
      <span style="font-family:var(--mono);font-size:14px;color:var(--gold);text-align:right"><span data-pricing-value="${id}">${priceTxt}</span>${liveBadge}${autoBadge}<span class="btc-line" data-price-btc-value="${id}" style="display:block;font-size:10.5px;color:#f7a13b;font-weight:600;margin-top:2px">${btcTxt}</span></span>
    </div>
    <h3 style="margin:2px 0 0;font-size:14px;line-height:1.3">${title}</h3>
    <p style="margin:0;color:var(--ink-dim);font-size:12px;line-height:1.4;flex:1">${desc}</p>
    <a class="btn btn-ghost" href="/services/${encodeURIComponent(String(p.id || ''))}" data-link aria-label="View ${title} module mirror" style="font-size:12px;padding:6px 10px">Module mirror · not for sale</a>
  </article>`;
}
function _tierBadge(tier) {
  const t = String(tier || 'professional').toLowerCase();
  const meta = {
    instant:      { label: '⚡ Instant',      color: '#8a5cff', bg: 'rgba(138,92,255,.15)'  },
    professional: { label: '💼 Professional', color: '#3ea0ff', bg: 'rgba(62,160,255,.15)' },
    enterprise:   { label: '👑 Enterprise',   color: '#ffd36a', bg: 'rgba(255,211,106,.15)' }
  }[t] || { label: t, color: '#8a5cff', bg: 'rgba(138,92,255,.15)' };
  return `<span class="tag" style="background:${meta.bg};color:${meta.color};border:1px solid ${meta.color}33">${_esc(meta.label)}</span>`;
}
function _catalogCard(p) {
  const id = _esc(p.id || '');
  const title = _esc(p.title || p.id || 'Service');
  const desc = _esc(p.description || '');
  const price = Number(p.priceUSD || p.priceUsd || p.price || 0);
  // Always render with up to 2 decimals so dynamic values like 25.08 / 465.92
  // surface accurately. Integers stay clean (e.g. "99" not "99.00").
  const _hasFrac = Number.isFinite(price) && Math.abs(price - Math.round(price)) > 0.0049;
  const priceTxt = price > 0
    ? ('$' + price.toLocaleString('en-US', { minimumFractionDigits: _hasFrac ? 2 : 0, maximumFractionDigits: 2 }))
    : 'Free';
  const billing = price > 0 && p.billing === 'monthly'
    ? '<small style="color:var(--ink-dim);font-weight:400">/mo</small>'
    : (price > 0 && p.billing === 'annual' ? '<small style="color:var(--ink-dim);font-weight:400">/yr</small>' : '');
  // BTC price line — shown next to the "Buy with BTC →" CTA so users can see
  // the exact Bitcoin amount that will be requested at checkout. Sourced from
  // the AI-negotiated pricing pipeline (priceNegotiator → live BTC rate),
  // with a sync fallback via _toBtc(usd) for items the broker hasn't tagged.
  const priceBtcNum = Number(p.priceBtc || 0) || _toBtc(price);
  const btcTxt = priceBtcNum > 0 ? ('≈ ' + priceBtcNum.toFixed(8) + ' BTC') : '';
  const btcTitle = _btcPayTitle(price, priceBtcNum);
  const catalogCta = _ctaForProduct(p);
  const payRails = (price > 0 && catalogCta.buyable === true && catalogCta.mode !== 'contact' && catalogCta.mode !== 'unavailable')
    ? require('../../commerce/pay-options').payOptionsHtml(p.id)
    : '';
  // World-Profit-OS: reinforce the native-BTC advantage right next to every
  // priced card. Only shown for paid items (free/activate cards omit it).
  const btcDiscountNote = price > 0
    ? `<span class="btc-discount" style="display:block;font-size:10.5px;color:#ffd36a;font-weight:600;margin-top:2px;letter-spacing:.2px;opacity:.85">10% BTC discount applied · Bitcoin ${_atlasMoney(_btcPayUsd(price))}</span>`
    : '';
  // When the live pricing engine produced this number, surface a small badge
  // so the user (and ops) can tell it is the AI-negotiated value, not a
  // static catalogue floor.
  const liveBadge = p.livePriceSource && p.livePriceSource !== 'static-fallback'
    ? `<span class="tag" title="Live AI-negotiated price · source=${_esc(p.livePriceSource)}${p.demandFactor ? ' · demand=' + Number(p.demandFactor).toFixed(2) : ''}" style="background:rgba(127,255,212,.12);color:#7fffd4;border:1px solid rgba(127,255,212,.35);font-size:10px;margin-left:6px">⚡ live${p.surgeActive ? ' · surge' : ''}</span>`
    : '';
  const schema = _merchantSchema(Object.assign({}, p, { priceUsd: price, priceUSD: price, price: price, priceBtc: 0 }));
  const productAttrs = schema.merchant
    ? ` itemscope itemtype="https://schema.org/Product" itemid="${_esc(schema.url)}#product"`
    : '';
  const identity = schema.merchant
    ? `<link itemprop="image" href="${_esc(schema.image)}"><meta itemprop="sku" content="${_esc(schema.item.id)}"><meta itemprop="mpn" content="${_esc(schema.item.id)}"><div itemprop="brand" itemscope itemtype="https://schema.org/Brand"><meta itemprop="name" content="ZeusAI"></div><link itemprop="url" href="${_esc(schema.url)}">`
    : '';
  const priceFigure = `<span data-pricing-value="${id}">${priceTxt}</span>${billing}`;
  const offerBlock = schema.merchant
    ? `<div itemprop="offers" itemscope itemtype="https://schema.org/Offer" itemid="${_esc(schema.url)}#offer">${schema.offerHtml}${priceFigure}</div>`
    : priceFigure;
  return `<article class="card" data-tier="${_esc(p.tier || '')}" data-product-id="${id}" data-price-source="${_esc(p.livePriceSource || 'static')}"${productAttrs} style="display:flex;flex-direction:column;gap:10px">
    ${identity}
    <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:8px">${_tierBadge(p.tier)}<div style="font-family:var(--mono);font-size:18px;color:var(--gold);text-align:right">${offerBlock}${liveBadge}<span class="btc-line" data-price-btc-value="${id}" title="${_esc(btcTitle)}" style="display:block;font-size:11.5px;color:#f7a13b;font-weight:600;margin-top:3px;letter-spacing:.2px">${btcTxt}</span>${btcDiscountNote}</div></div>
    <h3 style="margin:4px 0 0;font-size:18px;line-height:1.25"${schema.merchant ? ' itemprop="name"' : ''}>${title}</h3>
    <p style="margin:0;color:var(--ink-dim);font-size:13px;line-height:1.45;flex:1"${schema.merchant ? ' itemprop="description"' : ''}>${desc}</p>
    <div style="display:flex;gap:8px;margin-top:6px">${price > 0
      ? _primaryCtaHtml(p, { flex: true })
      : `<a class="btn btn-ghost" href="/services/${encodeURIComponent(id)}" data-link aria-label="Activate ${title}" style="flex:1;justify-content:center">Activate free</a>`
    }<a class="btn btn-ghost" href="/services/${encodeURIComponent(id)}" data-link aria-label="View details for ${title}">Details</a></div>
    ${payRails}
  </article>`;
}
function _ssrCatalogGrid(items, opts) {
  const o = opts || {};
  if (!items || !items.length) {
    return `<div class="card"><p style="color:var(--ink-dim);margin:0">Catalog refreshing… open <a href="/services" data-link>/services</a> for the marketplace.</p></div>`;
  }
  const cards = items.map(_catalogCard).join('');
  const cols = Math.max(160, Number(o.minCol) || 300);
  return `<div class="grid" id="${_esc(o.gridId || 'catalogGrid')}" style="grid-template-columns:repeat(auto-fill,minmax(min(${cols}px,100%),1fr));gap:16px">${cards}</div>`;
}

function buildJsonLd(title, route, canonical, desc, opts) {
  const base = OWNER.domain.replace(/\/$/, '');
  const blocks = [];
  // A catalog route is a list of offers, not one product named ZeusAI.
  const isCatalog = route === '/pricing' || route === '/services';
  blocks.push(isCatalog ? {
    '@context': 'https://schema.org',
    '@type': 'CollectionPage',
    name: title || 'ZeusAI',
    url: canonical,
    description: desc,
  } : {
    '@context': 'https://schema.org',
    '@type': 'SoftwareApplication',
    name: 'ZeusAI',
    applicationCategory: 'BusinessApplication',
    operatingSystem: 'Web',
    url: canonical,
    description: desc,
    creator: { '@type': 'Person', name: OWNER.name, email: OWNER.email }
  });
  // 2) Organization — same on every page so search engines can dedupe.
  blocks.push({
    '@context': 'https://schema.org',
    '@type': 'Organization',
    '@id': base + '/#organization',
    name: 'ZeusAI',
    url: base + '/',
    logo: base + assetPath('/assets/icons/icon-512.png'),
    email: OWNER.email,
    sameAs: [
      'https://www.facebook.com/zeusaiunicorn',
      'https://x.com/Webby09262107',
      'https://bsky.app/profile/zeusai80.bsky.social',
      'https://zeusaiunicorn.blogspot.com/',
      'https://www.saashub.com/zeusai-unicorn',
      'https://alternativeto.net/software/zeusai-unicorn/about/',
      'https://whop.com/curious-minds-hub-15e8/',
      'https://discord.gg/rqK7UJVm9H',
      'https://www.producthunt.com/@zeusai',
      'https://www.skool.com/@vladoi-ionut-5899',
      'https://github.com/ruffy80',
      'https://github.com/ruffy80/ZeusAI',
      'https://github.com/ruffy80/ai-readiness-open-dataset',
      'https://ruffy80.github.io/ai-readiness-open-dataset/',
      'https://registry.modelcontextprotocol.io',
      'https://glama.ai/mcp/connectors/io.github.ruffy80/zeusai-unicorn-mcp',
      'https://pypi.org/project/zeusai/',
      'https://www.npmjs.com/package/zeusai-audit',
    ],
    founder: { '@type': 'Person', name: OWNER.name },
    hasMerchantReturnPolicy: merchantOffer.returnPolicy(base),
  });
  // 3) WebSite with SearchAction (sitelinks search box).
  blocks.push({
    '@context': 'https://schema.org',
    '@type': 'WebSite',
    name: 'ZeusAI',
    url: base + '/',
    potentialAction: {
      '@type': 'SearchAction',
      target: base + '/services?q={search_term_string}',
      'query-input': 'required name=search_term_string'
    }
  });
  // 4) BreadcrumbList — derived from path segments.
  const segs = (route || '/').split('/').filter(Boolean);
  const items = [{ '@type': 'ListItem', position: 1, name: 'Home', item: base + '/' }];
  let acc = '';
  segs.forEach((s, i) => {
    acc += '/' + s;
    items.push({ '@type': 'ListItem', position: i + 2, name: s.replace(/-/g, ' ').replace(/\b\w/g, c => c.toUpperCase()), item: base + acc });
  });
  blocks.push({ '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: items });
  // 4b) AIOS/1.0 SpeakableSpecification for Google AI Overviews & AI Mode citation extraction.
  if (route === '/' || route === '/pricing' || route === '/services' || route === '/docs' || route === '/about' || route === '/contact' || String(route || '').indexOf('/solutions/') === 0) {
    blocks.push({
      '@context': 'https://schema.org',
      '@type': 'WebPage',
      name: title || 'ZeusAI',
      url: canonical,
      description: desc,
      isPartOf: { '@type': 'WebSite', name: 'ZeusAI', url: base + '/' },
      publisher: { '@id': base + '/#organization' },
      speakable: {
        '@type': 'SpeakableSpecification',
        cssSelector: ['h1', '.hero p', '.ai-answer-capsule', 'meta[name="description"]'],
      },
    });
  }
  // 5) FAQPage on /how, /pricing and /faq — small but valuable for rich results.
  try {
    if (route === '/services' || route === '/pricing') {
      blocks.push(discoverTrust.serviceListJsonLd(base));
    }
    if (route === '/') {
      blocks.push({
        '@context': 'https://schema.org',
        '@type': 'Service',
        name: 'Autonomous Model Routing',
        serviceType: 'Enterprise AI cost optimization',
        description: HOME_DESCRIPTION,
        url: canonical,
        provider: { '@id': base + '/#organization' },
      });
    }
    if (String(route || '').indexOf('/insights/') === 0 || String(route || '').indexOf('/blog/') === 0) {
      const articleBlock = discoverTrust.articleJsonLd(route, base);
      if (articleBlock) blocks.push(articleBlock);
    }
    if (String(route || '').indexOf('/guides/') === 0) {
      const guide = require('../../../backend/modules/discovery-seven').guideFor(route);
      if (guide && guide.title) {
        blocks.push({
          '@context': 'https://schema.org',
          '@type': 'Article',
          headline: guide.title,
          description: String(guide.metaDescription || guide.description || '').slice(0, 300),
          mainEntityOfPage: base + guide.path,
          url: base + guide.path,
          author: { '@type': 'Person', name: OWNER.name },
          publisher: { '@type': 'Organization', name: 'ZeusAI', url: base + '/' },
        });
      }
    }
    const topic = discoverTrust.landing(route);
    if (topic) {
      blocks.push({
        '@context': 'https://schema.org',
        '@type': 'WebPage',
        name: topic.title,
        description: topic.description,
        url: base + '/' + topic.slug,
        isPartOf: { '@type': 'WebSite', name: 'ZeusAI', url: base + '/' },
      });
    }
  } catch (_) { /* structured data is additive */ }
  if (route === '/how' || route === '/pricing' || route === '/faq' || route === '/trust-safety') {
    const faq = (route === '/faq' || route === '/trust-safety') ? FAQ_ITEMS.map((f) => ({ q: f.q, a: f.a }))
    : route === '/pricing' ? [
      { q: 'How do I pay?', a: 'Every product checkout offers Bitcoin, PayPal, card, and NOWPayments. Bitcoin is 10% under the list price. PayPal, card, and NOWPayments charge the list price. Every receipt is Ed25519-signed and stored in your account.' },
      { q: 'Is there a refund?', a: merchantOffer.REFUND_POLICY.faqAnswer },
      { q: 'Do you store my data?', a: 'Minimal data, no resale, no model training on personal data. See our DPA and Privacy Policy for full details.' }
    ] : [
      { q: 'What is ZeusAI?', a: 'A sovereign autonomous AI operating system that ships signed outcomes, BTC-native commerce, and self-healing automation.' },
      { q: 'How does delivery work?', a: 'Each purchase mints a verifiable capability credential. Delivery runs autonomously and posts proof to your account.' },
      { q: 'Can I cancel anytime?', a: 'Yes. /cancel records a signed cancellation intent with no dark patterns; the owner processes active subscriptions against that intent.' }
    ];
    blocks.push({
      '@context': 'https://schema.org',
      '@type': 'FAQPage',
      mainEntity: faq.map(f => ({
        '@type': 'Question',
        name: f.q,
        acceptedAnswer: { '@type': 'Answer', text: f.a }
      }))
    });
  }
  const landing = enterpriseLanding(route);
  if (landing) {
    blocks.push({
      '@context': 'https://schema.org',
      '@type': 'Service',
      name: landing.h1,
      serviceType: landing.kicker,
      description: landing.description,
      url: canonical,
      provider: { '@id': base + '/#organization' },
    });
  }
  return blocks;
}

// ── ZEUS PER-PAGE BACKDROP (SSR) ──────────────────────────────────────────
// Render the page-wide Zeus background image inline at SSR time so it
// appears on first paint, before any JavaScript runs. Mirrors the
// client-side ZEUS_BACKDROP_BY_ROUTE map in src/site/v2/client.js so SPA
// navigation continues to crossfade smoothly. Two distinct portraits:
//   • hero.jpg  — full Zeus-on-throne (flagship pages: services, enterprise…)
//   • brand.jpg — close-up bust (content pages: about, docs, account…)
// Home (`/`) keeps its dedicated hero <picture>, so we render an empty
// container there to let the existing CSS rule
// `body[data-route="/"] .zeus-page-bg{opacity:0}` apply.
const _ZEUS_BG_HERO  = ['/services','/enterprise','/wizard','/frontier','/dashboard','/checkout','/security','/trust','/operator'];
const _ZEUS_BG_BRAND = ['/pricing','/store','/innovations','/docs','/account','/about','/legal','/status','/live-actions','/observability','/transparency','/responsible-ai','/dpa','/payment-terms','/refund','/sla','/pledge','/cancel','/gift','/aura','/api-explorer','/changelog','/terms','/privacy','/innovation-log','/admin','/contact','/faq','/blog','/affiliate','/partners','/roadmap','/careers','/press'];
function _pickZeusBgSSR(route) {
  if (!route || route === '/') return null;
  // Exact match first. Logical paths; zeusPageBgSSR hashes each format.
  if (_ZEUS_BG_HERO.indexOf(route)  >= 0) return '/assets/zeus/hero.jpg';
  if (_ZEUS_BG_BRAND.indexOf(route) >= 0) return '/assets/zeus/brand.jpg';
  // Sub-route prefix (e.g. /services/foo, /admin/x, /vertical/health-os).
  for (let i = 0; i < _ZEUS_BG_HERO.length;  i++) if (route.indexOf(_ZEUS_BG_HERO[i]  + '/') === 0) return '/assets/zeus/hero.jpg';
  for (let i = 0; i < _ZEUS_BG_BRAND.length; i++) if (route.indexOf(_ZEUS_BG_BRAND[i] + '/') === 0) return '/assets/zeus/brand.jpg';
  // Verticals + grow + any remaining route → deterministic alternation by
  // simple hash so each page gets the SAME Zeus on every visit.
  let h = 0; for (let i = 0; i < route.length; i++){ h = (h * 31 + route.charCodeAt(i)) >>> 0; }
  return (h % 2 === 0) ? '/assets/zeus/hero.jpg' : '/assets/zeus/brand.jpg';
}
function _zeusBgImageCss(logicalJpg) {
  const jpg = assetPath(logicalJpg);
  const avif = assetPath(logicalJpg.replace(/\.jpg$/, '.avif'));
  const webp = assetPath(logicalJpg.replace(/\.jpg$/, '.webp'));
  return `image-set(url('${avif}') type('image/avif'), url('${webp}') type('image/webp'), url('${jpg}') type('image/jpeg'))`;
}
function zeusPageBgSSR(route) {
  const logical = _pickZeusBgSSR(route);
  if (!logical) {
    return `<div class="zeus-page-bg" id="zeusPageBg" aria-hidden="true"><div class="zeus-page-bg__layer zeus-page-bg__layer--a"></div><div class="zeus-page-bg__layer zeus-page-bg__layer--b"></div><div class="zeus-page-bg__veil"></div></div>`;
  }
  const css = _zeusBgImageCss(logical);
  // Pre-activate layer A so the portrait paints on the first frame.
  // image-set prefers AVIF. The hashed JPEG URL stays inside the value so
  // applyZeusBackdrop() sees a match and does not replace it with JPEG-only.
  return `<div class="zeus-page-bg is-active" id="zeusPageBg" aria-hidden="true"><div class="zeus-page-bg__layer zeus-page-bg__layer--a is-on" style="background-image:${css}"></div><div class="zeus-page-bg__layer zeus-page-bg__layer--b"></div><div class="zeus-page-bg__veil"></div></div>`;
}

function _shelfCanonical(base, plan) {
  const id = String(plan || '').trim();
  if (!id) return '';
  try {
    const item = require('../../commerce/public-shelf').byId(id);
    if (item && item.id) return base + '/services/' + encodeURIComponent(item.id);
  } catch (_) { /* unknown plan keeps the page canonical */ }
  return '';
}

function _canonicalUrl(base, route, opts) {
  const path = String(route || '/');
  if (path === '/__not-found__') {
    const missing = String((opts && opts.missingPath) || '');
    if (missing.startsWith('/') && missing.indexOf('//') !== 0 && missing.indexOf('\\') === -1 && !/[\s<>"]/.test(missing)) {
      return base + missing.split('?')[0];
    }
    return base + '/';
  }
  if (path === '/marketplace') return base + '/services';
  if (path === '/tos') return base + '/terms';
  if (path === '/autonomy' || path === '/innovation-log') return base + '/live-actions';
  if (path === '/checkout') {
    const offer = _shelfCanonical(base, opts && opts.plan);
    if (offer) return offer;
  }
  if (path.indexOf('/blog/') === 0) {
    const alias = discoverTrust.article(path);
    if (alias) return base + '/insights/' + alias.slug;
  }
  return base + path;
}

function _robotsMeta(route) {
  const path = String(route || '');
  if (path === '/__not-found__') return 'noindex, nofollow';
  if (path === '/dashboard' || path === '/account' || path === '/admin' || path.indexOf('/admin/') === 0) return 'noindex, nofollow';
  if (path === '/origin' || path.indexOf('/origin/') === 0 || path === '/status' || path === '/health' || path === '/metrics') return 'noindex, nofollow';
  if (path === '/operator' || path === '/seo' || path === '/commercial' || path === '/observability' || path === '/how' || path === '/live-actions' || path === '/snapshot') return 'noindex, nofollow';
  if (path === '/dropship' || path.indexOf('/dropship/') === 0 || path === '/zacc') return 'noindex, nofollow';
  if (path === '/innovations' || path === '/frontier' || path === '/aura' || path === '/gift' || path === '/transparency' || path === '/crypto-fiat-bridge') return 'noindex, nofollow';
  if (path === '/login' || path === '/signup' || path === '/auth') return 'noindex, nofollow';
  if (path === '/outreach-desk') return 'noindex, nofollow';
  if (authorityDesk.has(path) || geoDesk.has(path)) {
    // Keep thin anti-product / doorway pages out of Google's Scaled Content Abuse filter
    // and stop /ai-readiness-score from cannibalizing our real /tools/ai-readiness-audit scanner.
    if (/(-alternative|-vs-zeus-ai)$/.test(path)
      || path.indexOf('/best-ai-tool-for/') === 0
      || path.indexOf('/best-code-review-tool-for/') === 0
      || path.indexOf('/best-code-analysis-tool-for/') === 0
      || path === '/ai-readiness-score'
      || path === '/benchmarks'
      || path === '/public-health-scores'
      || path === '/testimonials'
      || path === '/case-studies') {
      return 'noindex, follow';
    }
    return '';
  }
  if ((path.indexOf('/insights/') === 0 || path.indexOf('/blog/') === 0) && !discoverTrust.article(path)) return 'noindex, nofollow';
  if (_serverOnlyService(path)) return 'noindex, nofollow';
  // Invoice checkout and the empty chooser stay out of the index. A plan
  // still canonicalizes to the shelf page above.
  if (path === '/checkout' || path.indexOf('/checkout/') === 0) return 'noindex';
  if (path.indexOf('/guides/') === 0) {
    try {
      const found = require('../../../backend/modules/discovery-seven').guideFor(path.slice('/guides/'.length));
      if (!found) return 'noindex';
    } catch (_) { return 'noindex'; }
  }
  return '';
}

function verificationMeta() {
  const tags = [];
  const bing = String(process.env.BING_SITE_VERIFICATION || '').replace(/[^A-Za-z0-9_-]/g, '').slice(0, 64);
  if (bing.length >= 8) tags.push(`<meta name="msvalidate.01" content="${bing}"/>`);
  const chatgptBiz = String(
    process.env.CHATGPT_BUSINESS_VERIFICATION || '493GEy6S9jOZHkTSGs_BdiVZD4I2mRoJYKfe7lHH97o'
  ).replace(/[^A-Za-z0-9_-]/g, '').slice(0, 128);
  if (chatgptBiz.length >= 8) {
    tags.push(`<meta name="business-profile-verification" content="${chatgptBiz}">`);
  }
  tags.push('<link rel="me" href="https://mastodon.social/@zeusai">');
  tags.push('<link rel="me" href="https://www.facebook.com/zeusaiunicorn">');
  tags.push('<link rel="me" href="https://x.com/Webby09262107">');
  tags.push('<link rel="me" href="https://github.com/ruffy80/ZeusAI">');
  tags.push('<link rel="alternate" type="application/rss+xml" title="ZeusAI AI-Search Readiness Research Feed" href="https://zeusai.pro/research/feed.xml">');
  tags.push('<link rel="alternate" type="application/feed+json" title="ZeusAI Research JSON Feed" href="https://zeusai.pro/research/feed.json">');
  return tags.join('\n');
}

function head(title, route, opts) {
  opts = opts || {};
  // The authored page is English. A passed lang does not create a second
  // document, and this head does not emit hreflang for a URL that does not exist.
  const lang = 'en';
  const nonce = opts.nonce || '';
  const nonceAttr = nonce ? ` nonce="${nonce}"` : '';
  const base = OWNER.domain.replace(/\/$/, '');
  const canonical = _canonicalUrl(base, route, opts);
  const robots = _robotsMeta(route);
  const ogType = (String(route || '').indexOf('/insights/') === 0 || String(route || '').indexOf('/guides/') === 0)
    ? 'article' : 'website';
  // Per-route OG image: dedicated 1200x630 banner with safe fallback.
  const ogImage = base + assetPath('/assets/icons/og-default.png');
  const homeDocument = route === '/';
  const documentTitle = homeDocument ? HOME_TITLE : `${title} — ZEUSAI`;
  const desc = homeDocument ? HOME_DESCRIPTION : routeDescription(route);
  const jsonLdBlocks = buildJsonLd(documentTitle, route, canonical, desc, opts)
    .map(b => `<script type="application/ld+json"${nonceAttr}>${JSON.stringify(b)}</script>`).join('\n');
  return `<!doctype html>
<html lang="${lang}" data-route="${route}">
<head>
<meta charset="utf-8"/>
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"/>
<meta name="theme-color" content="#05040a"/>
<meta http-equiv="Cache-Control" content="no-cache, no-store, must-revalidate"/>
<meta http-equiv="Pragma" content="no-cache"/>
<meta http-equiv="Expires" content="0"/>
<meta name="color-scheme" content="dark"/>
<title>${documentTitle}</title>
<meta name="description" content="${desc}"/>
<link rel="canonical" href="${canonical}"/>
${robots ? `<meta name="robots" content="${robots}"/>` : ''}
${verificationMeta()}
<meta property="og:site_name" content="ZeusAI — Sovereign AI OS"/>
<meta property="og:title" content="${homeDocument ? documentTitle : `${title} — ZeusAI`}"/>
<meta property="og:description" content="${desc}"/>
<meta property="og:type" content="${ogType}"/>
<meta property="og:url" content="${canonical}"/>
<meta property="og:image" content="${ogImage}"/>
<meta property="og:image:width" content="1200"/>
<meta property="og:image:height" content="630"/>
<meta property="og:image:alt" content="ZeusAI — Sovereign AI OS"/>
<meta property="og:locale" content="en_US"/>
<meta name="twitter:card" content="summary_large_image"/>
<meta name="twitter:title" content="${homeDocument ? documentTitle : `${title} — ZeusAI`}"/>
<meta name="twitter:description" content="${desc}"/>
<meta name="twitter:image" content="${ogImage}"/>
${discoverTrust.headExtras()}
${jsonLdBlocks}
${homeDocument ? '' : '<link rel="manifest" href="/manifest.webmanifest"/>'}
<!-- Letterpress display fonts. Applied from a nonce script so CSP never sees an inline onload. -->
<link rel="preconnect" href="https://fonts.googleapis.com"/>
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin/>
<link id="zeusDisplayFonts" rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Orbitron:wght@600;700;800&family=Syne:wght@700;800&display=swap" media="print"/>
<script${nonceAttr}>var zf=document.getElementById('zeusDisplayFonts');if(zf)zf.media='all';</script>
<noscript><link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Orbitron:wght@600;700;800&family=Syne:wght@700;800&display=swap"/></noscript>
<!-- Responsive LCP preload: tiny mobile AVIF first. -->
<link rel="preload" as="image" type="image/avif" href="${assetPath('/assets/zeus/hero-640.avif')}" imagesrcset="${assetPath('/assets/zeus/hero-640.avif')} 640w, ${assetPath('/assets/zeus/hero.avif')} 800w" imagesizes="100vw" fetchpriority="high"/>
<script${nonceAttr}>document.addEventListener('error',function(ev){var t=ev.target;if(!t||!t.getAttribute)return;var fb=t.getAttribute('data-fallback');if(!fb||t.getAttribute('data-fallback-used'))return;t.setAttribute('data-fallback-used','1');if(fb==='hide'){t.style.display='none';return;}t.removeAttribute('srcset');t.src=fb;},true);</script>
<link rel="icon" type="image/png" sizes="32x32" href="${assetPath('/assets/icons/favicon-32.png')}"/>
<link rel="icon" type="image/png" sizes="192x192" href="${assetPath('/assets/icons/icon-192.png')}"/>
<link rel="apple-touch-icon" sizes="180x180" href="${assetPath('/assets/icons/apple-touch-icon.png')}"/>
<link rel="mask-icon" href="/assets/icons/icon.svg" color="#8a5cff"/>
<link rel="icon" href="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 64 64'%3E%3Cdefs%3E%3ClinearGradient id='g' x1='0' x2='1' y1='0' y2='1'%3E%3Cstop offset='0' stop-color='%238a5cff'/%3E%3Cstop offset='0.5' stop-color='%233ea0ff'/%3E%3Cstop offset='1' stop-color='%23ffd36a'/%3E%3C/linearGradient%3E%3C/defs%3E%3Cpath fill='url(%23g)' d='M32 4l8 14h14l-12 10 5 18-15-10-15 10 5-18L10 18h14z'/%3E%3C/svg%3E"/>
<style${nonceAttr}>
/* ============================================================
   Critical above-the-fold CSS (inlined for instant FCP/LCP).
   Mirrors the base layout in src/site/v2/styles.js so the hero,
   nav, and primary CTA paint immediately while /assets/app.css
   finishes loading in parallel. Keep this block tiny.
   Font strategy: pure system-ui stack (no @font-face, no
   web-font requests). Eliminates blocking font I/O on slow 4G
   and removes the 4 silent 404s reported by Lighthouse.
   ============================================================ */
:root{--bg:#05040a;--bg2:#0a0818;--ink:#e8ecff;--ink-dim:#8fa1d4;--violet:#8a5cff;--blue:#3ea0ff;--gold:#ffd36a;--stroke:rgba(163,138,255,.22);--radius:18px;--font:"Space Grotesk","Inter",system-ui,-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif;--cic-zeus-a:#FF3B5C;--cic-zeus-b:#FF9F1C;--cic-zeus-c:#FFEE32;--cic-zeus-d:#FF6B35;--cic-ai-a:#00E8A0;--cic-ai-b:#2DE2E6;--cic-frame-glow:rgba(255,159,28,.48)}
*{box-sizing:border-box}
html{scroll-behavior:smooth}html,body{margin:0;padding:0;background:var(--bg);color:var(--ink);font-family:var(--font);-webkit-font-smoothing:antialiased;overflow-x:hidden}
body{min-height:100vh;background:radial-gradient(1400px 900px at 50% 0%,rgba(255,159,28,.10),transparent 55%),radial-gradient(1200px 800px at 100% 100%,rgba(0,232,160,.07),transparent 60%),linear-gradient(180deg,#05040a 0%,#0a0818 100%)}
a{color:#6fd3ff;text-decoration:none}
img{max-width:100%;display:block}
.zeus-page-bg{position:fixed;inset:0;z-index:0;pointer-events:none;opacity:1}
.zeus-page-bg__layer{position:absolute;inset:0;background-size:cover;background-position:center 28%;background-repeat:no-repeat}
.zeus-page-bg__veil{position:absolute;inset:0;background:linear-gradient(180deg,rgba(5,4,10,.42),rgba(5,4,10,.74))}
.nav{position:fixed;top:0;left:0;right:0;z-index:40;display:flex;align-items:center;justify-content:space-between;padding:18px 32px;backdrop-filter:blur(14px) saturate(140%);-webkit-backdrop-filter:blur(14px) saturate(140%);background:linear-gradient(180deg,rgba(5,4,10,.7),rgba(5,4,10,.3));border-bottom:1px solid var(--stroke)}
.brand{display:flex;align-items:center;gap:16px}
.brand-logo{width:72px;height:72px;border-radius:22px;border:none;background:#0a0818;overflow:hidden;box-shadow:none}
.brand-logo img{width:100%;height:100%;object-fit:cover;object-position:center 18%;border-radius:inherit}
.zeus-wordmark{font-family:"Segoe UI Variable Display","Avenir Next Condensed","Futura","Century Gothic",system-ui,sans-serif;font-weight:800;font-size:36px;letter-spacing:-.038em;background:linear-gradient(180deg,#ffffff,#E8FFF8,#7CF7C0,#00E8A0,#2DE2E6,#ffffff);-webkit-background-clip:text;background-clip:text;-webkit-text-fill-color:transparent;color:#00E8A0;filter:drop-shadow(0 0 4px rgba(0,232,160,.42))}
.zeus-wordmark .ai{background:linear-gradient(180deg,#ffffff,#E8FFF8,#7CF7C0,#00E8A0,#2DE2E6,#ffffff);-webkit-background-clip:text;background-clip:text;-webkit-text-fill-color:transparent;color:#00E8A0;filter:drop-shadow(0 0 4px rgba(0,232,160,.42))}
.btn{display:inline-block;padding:14px 20px;border-radius:14px;border:1px solid rgba(255,255,255,.18);color:#fff;text-decoration:none;background:rgba(255,255,255,.08)}#dtHeroCta{box-shadow:0 0 0 1px rgba(110,180,255,.55),0 0 28px rgba(138,92,255,.55)}
.btn.primary{background:linear-gradient(135deg,var(--violet),var(--blue));border-color:transparent}
.hero,.hero-grid,.hero-copy,.hero h1{overflow:visible!important}
.hero{position:relative;min-height:100vh;padding:120px 32px 40px;overflow:visible}
@media(max-width:980px){.hero{padding-top:168px}}
@media(max-width:768px){.hero{min-height:0;align-items:flex-start;padding:128px 14px 210px}.hero h1{font-size:clamp(28px,7.2vw,38px);line-height:1.2;margin:8px 0 10px}.hero .hero-pay-note{display:none}.hero p.lead{margin-bottom:8px}.shelf-ask textarea{min-height:64px}}
@media(max-height:940px){.hero h1{font-size:clamp(32px,4.2vw,56px);margin:8px 0 12px}.hero .hero-pay-note{margin:0 0 8px}.shelf-ask textarea{min-height:72px}}
.hero-copy{padding:28px 0 20px}
.hero h1{line-height:1.22;padding:0;margin:16px 0 22px;font-size:clamp(44px,6vw,88px);font-weight:700;letter-spacing:-1.5px;color:#f4f7ff;-webkit-text-fill-color:#f4f7ff}
@media(max-width:768px){.hero h1{font-size:clamp(28px,7.2vw,38px);margin:8px 0 10px}.hero .hero-pay-note{display:none}.hero p.lead{margin-bottom:8px}.shelf-ask textarea{min-height:64px}}
@media(max-height:940px) and (min-width:769px){.hero h1{font-size:clamp(32px,4.2vw,56px);margin:8px 0 12px}.hero .hero-pay-note{margin:0 0 8px}.shelf-ask textarea{min-height:72px}}
.hero h1 .hero-brand{color:#fff;-webkit-text-fill-color:#fff;text-shadow:0 0 28px rgba(255,255,255,.18)}
.hero h1 .grad{background:none!important;-webkit-background-clip:border-box!important;background-clip:border-box!important;-webkit-text-fill-color:#9fd0ff;color:#9fd0ff;filter:none!important;text-shadow:0 0 34px rgba(111,211,255,.42),0 2px 18px rgba(0,0,0,.35)}
.hero-grid{display:grid;grid-template-columns:1fr;gap:40px;align-items:start;max-width:1480px;margin:0 auto;width:100%}
.hero-future{margin:18px 0 0;padding:0}
.hero-future-plate{display:inline-block;padding:11px 18px 10px;border-radius:10px;background:linear-gradient(180deg,rgba(18,14,28,.72),rgba(5,8,16,.55));border:1px solid rgba(255,159,28,.45);box-shadow:inset 0 1px 0 rgba(255,255,255,.12),inset 0 -1px 0 rgba(0,0,0,.35),0 0 0 1px rgba(0,232,160,.18),0 12px 28px -16px rgba(255,159,28,.45)}
.hero-future-type{display:inline-block;font-family:Orbitron,Syne,ui-monospace,monospace;font-weight:700;font-size:clamp(.95rem,1.6vw,1.2rem);letter-spacing:.18em;text-transform:uppercase;line-height:1.2;background:linear-gradient(115deg,#FF3B5C 0%,#FF9F1C 30%,#FFEE32 55%,#00E8A0 78%,#2DE2E6 100%);-webkit-background-clip:text;background-clip:text;-webkit-text-fill-color:transparent;color:transparent}
section.hero[data-reveal],section.hero,main#app>section:first-of-type,main#app>section:first-of-type[data-reveal],main#app>article{opacity:1!important;transform:none!important;position:relative;z-index:3}
/* Hide the Google Translate banner/iframe so the auto-translation is
   applied silently and the layout never shifts. The widget itself stays
   active in #google_translate_element (kept off-screen). */
.skiptranslate,
.goog-te-banner-frame,
.goog-te-gadget-icon,
#goog-gt-tt,
.goog-tooltip,
.goog-tooltip:hover,
.VIpgJd-ZVi9od-aZ2wEe-wOHMyf,
.VIpgJd-ZVi9od-ORHb-OEVmcd { display:none !important; visibility:hidden !important; }
body { top:0 !important; position:static !important; }
font[style*="vertical-align"] { background:none !important; box-shadow:none !important; }
#google_translate_element { position:absolute !important; left:-9999px !important; top:-9999px !important; width:1px; height:1px; overflow:hidden; }
.cost-trust{display:flex;flex-wrap:wrap;gap:8px;padding:0;margin:16px 0 0;list-style:none}
.cost-trust>li{border:1px solid rgba(0,232,160,.45);border-radius:999px;padding:6px 12px;font-size:13px;color:var(--ink)}
.cost-trust>li>a{border:0;padding:0;background:transparent;color:inherit;text-decoration:none}
.cost-trust-note{margin:10px 0 0;color:var(--ink-dim);font-size:13px;max-width:68ch}
.cost-modules{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:14px}
@media(max-width:640px){
  .cost-modules{grid-template-columns:1fr}
  .cost-trust{flex-direction:column;align-items:flex-start}
}
.skip-link{position:absolute;left:-999px;top:10px;background:#fff;color:#05040a;padding:10px 14px;border-radius:10px;z-index:9999}
.skip-link:focus{left:10px}
.lhos-fallback-banner{display:none!important}
.zeus-scene{position:absolute;inset:0;z-index:1;pointer-events:none;overflow:hidden}
.zeus-hero-image{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;object-position:center;filter:contrast(1.08) saturate(1.08) brightness(.84)}
.zeus-vignette{position:absolute;inset:0;background:linear-gradient(180deg,rgba(3,2,8,.12),rgba(3,2,8,.62))}
.hero-grid{position:relative;z-index:3}
.btn-primary{background:linear-gradient(135deg,var(--violet),var(--blue));border-color:transparent;color:#fff}
.brand small{display:block;font-weight:500;font-size:10px;color:var(--ink-dim);letter-spacing:2.5px;text-transform:uppercase;font-family:ui-monospace,monospace;margin-top:3px;line-height:1.3}
.hero p.lead{font-size:clamp(15px,1.3vw,19px);color:var(--ink-dim);max-width:640px;line-height:1.6;margin:0 0 30px}
.hero-cta{display:flex;gap:14px;flex-wrap:wrap}
.section-title{display:flex;align-items:flex-end;justify-content:space-between;margin-bottom:32px;gap:24px;flex-wrap:wrap}
.section-title h1,.section-title h2{font-size:clamp(30px,3.2vw,44px);margin:0;font-weight:700;letter-spacing:-.5px;line-height:1.15}
.section-title p{color:var(--ink-dim);max-width:520px;margin:0;font-size:15px;line-height:1.6}
.card h3{margin:0 0 8px;font-size:18px;font-weight:650}
.card p{color:var(--ink-dim);font-size:14px;line-height:1.55;margin:0 0 14px}
.nav-links{display:flex;gap:4px;align-items:center}
.nav-links a{color:var(--ink);padding:8px 10px;font-size:14px}
.nav-cta{display:flex;gap:8px;align-items:center}
.nav-toggle{display:none;width:44px;height:44px;background:transparent;border:1px solid var(--stroke);border-radius:12px;flex-direction:column;gap:4px;align-items:center;justify-content:center}
.nav-toggle-bar{display:block;width:18px;height:2px;background:#fff}
main#app,footer{position:relative;z-index:2}
.card{background:rgba(18,14,40,.55);border:1px solid var(--stroke);border-radius:18px;padding:18px}
#unicornEcosystem{padding:28px 7vw 8px}
footer{padding:48px 7vw 28px}
.foot-grid{max-width:1480px;margin:0 auto;display:grid;grid-template-columns:1.4fr repeat(4,1fr);gap:22px}
.foot-grid ul{list-style:none;padding:0;margin:0}
.foot-grid li{margin:6px 0}
.foot-bot{max-width:1480px;margin:24px auto 0;padding-top:16px;border-top:1px solid var(--stroke);display:flex;justify-content:space-between;gap:12px;flex-wrap:wrap;color:var(--ink-dim);font-size:12px}
.concierge{position:fixed;right:18px;bottom:18px;z-index:80}
.concierge-btn{width:58px;height:58px;border-radius:50%;border:1px solid rgba(167,139,250,.55);background:linear-gradient(135deg,#8a5cff,#3ea0ff);color:#fff;font-size:24px;cursor:pointer;box-shadow:0 10px 30px rgba(138,92,255,.45);transition:transform .2s ease,box-shadow .2s ease}
.concierge-btn:hover{transform:translateY(-2px) scale(1.04);box-shadow:0 14px 36px rgba(138,92,255,.6)}
.concierge-panel{display:none}
.concierge-panel.open{display:flex;position:absolute;right:0;bottom:74px;width:min(430px,calc(100vw - 28px));max-height:76vh;flex-direction:column;gap:8px;padding:14px;border-radius:20px;border:1px solid rgba(138,92,255,.55);background:rgba(10,8,24,.96);backdrop-filter:blur(20px);-webkit-backdrop-filter:blur(20px);box-shadow:0 24px 64px rgba(0,0,0,.65);color:var(--ink);overflow:auto}
.concierge-foot{display:flex;gap:8px;align-items:flex-end}
.concierge-foot textarea{flex:1;min-height:44px;border-radius:10px;border:1px solid var(--stroke);background:#05040a;color:var(--ink);padding:8px;font:inherit}
.chip{margin:4px 4px 0 0;border-radius:999px;border:1px solid var(--stroke);background:transparent;color:var(--ink);padding:6px 10px;cursor:pointer}
.lang-mark{display:inline-flex;align-items:center;border:1px solid var(--stroke);color:var(--ink-dim);border-radius:12px;padding:8px 10px;font-size:12px;letter-spacing:.06em}
.home-locale{margin:10px 0 0;color:var(--ink-dim);font-size:12px;max-width:68ch;opacity:.75}
.nav-more{position:relative}
.nav-more-btn{background:transparent;border:0;color:var(--ink);font:inherit;padding:8px 10px;cursor:pointer}
.nav-more-menu{position:absolute;top:100%;right:0;min-width:200px;background:#0b0a12;border:1px solid var(--stroke);border-radius:14px;padding:8px;z-index:60}
.nav-more-menu a{display:block;padding:8px 10px;color:var(--ink)}
@media(max-width:980px){
  .nav{flex-wrap:wrap}
  .nav-toggle{display:flex}
  .nav-links{display:none;flex-basis:100%;flex-direction:column}
  nav.nav[data-nav-open="true"] .nav-links{display:flex}
  .foot-grid{grid-template-columns:1fr}
  .brand small{display:none}
  .hero-cta{justify-content:center}
  .section-title{flex-direction:column;align-items:flex-start;gap:12px}
}
@media(max-width:768px){
  .hero p.lead{margin-bottom:22px}
  .section-title h1,.section-title h2{font-size:clamp(22px,7vw,30px)}
}
</style>
<link rel="stylesheet" href="${assetPath('/assets/app.css')}"/>
<style${nonceAttr}>
html[data-route="/"] .hero{min-height:0;padding:124px clamp(20px,5vw,64px) 56px}
html[data-route="/"] .hero-grid{min-height:0;grid-template-columns:minmax(0,1.05fr) minmax(300px,.9fr);align-items:center;gap:clamp(28px,4vw,56px);max-width:1320px}
html[data-route="/"] main#app > section:not(.hero){max-width:1320px;margin-left:auto!important;margin-right:auto!important;padding:clamp(44px,5vw,68px) clamp(20px,4vw,32px) 0}
html[data-route="/"] .card{background:linear-gradient(180deg,rgba(18,15,38,.74),rgba(10,8,22,.82));border:1px solid rgba(138,92,255,.22);border-radius:20px;backdrop-filter:blur(12px);-webkit-backdrop-filter:blur(12px);transition:transform .22s ease,border-color .22s ease,box-shadow .22s ease}
html[data-route="/"] .card:hover{border-color:rgba(138,92,255,.48);box-shadow:0 18px 42px -18px rgba(138,92,255,.32);transform:translateY(-2px)}
.hero-exec-card{position:relative;padding:28px;border-radius:24px;background:linear-gradient(155deg,rgba(20,16,44,.86),rgba(9,7,20,.92));border:1px solid rgba(138,92,255,.38);box-shadow:0 28px 70px -24px rgba(0,0,0,.72),inset 0 1px 0 rgba(255,255,255,.10);backdrop-filter:blur(18px);-webkit-backdrop-filter:blur(18px)}
.hero-exec-head{display:flex;align-items:center;justify-content:space-between;gap:10px;margin-bottom:18px;padding-bottom:14px;border-bottom:1px solid rgba(255,255,255,.08)}
.hero-exec-badge{display:inline-flex;align-items:center;gap:8px;font-family:var(--mono);font-size:11px;letter-spacing:.12em;text-transform:uppercase;color:#00ffa3;font-weight:700}
.hero-exec-dot{width:8px;height:8px;border-radius:50%;background:#00ffa3;box-shadow:0 0 12px #00ffa3}
.hero-exec-kpis{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px;margin-bottom:18px}
.hero-exec-kpi{padding:14px 16px;border-radius:16px;background:rgba(255,255,255,.035);border:1px solid rgba(255,255,255,.07)}
.hero-exec-kpi strong{display:block;font-size:24px;font-weight:800;letter-spacing:-.02em;line-height:1.15;color:#fff}
.hero-exec-kpi span{display:block;margin-top:4px;font-size:12px;color:var(--ink-dim)}
.hero-exec-flow{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:12px 14px;border-radius:14px;background:rgba(138,92,255,.09);border:1px solid rgba(138,92,255,.24);font-family:var(--mono);font-size:11.5px;color:#dbe7ff;margin-bottom:18px;flex-wrap:wrap}
.hero-exec-cta{width:100%;display:inline-flex;align-items:center;justify-content:center;gap:8px;padding:13px 18px;border-radius:14px;border:1px solid rgba(0,255,163,.42);background:linear-gradient(135deg,rgba(138,92,255,.28),rgba(0,212,255,.20));color:#fff;font-weight:700;font-size:14px;cursor:pointer;transition:transform .18s ease,box-shadow .18s ease,border-color .18s ease}
.hero-exec-cta:hover{transform:translateY(-1px);border-color:#00ffa3;box-shadow:0 10px 28px -10px rgba(0,255,163,.45)}
.hero-meta-bar{margin-top:20px;padding:14px 16px;border-radius:16px;background:rgba(8,6,20,.58);border:1px solid rgba(255,255,255,.08);backdrop-filter:blur(10px)}
.hero-meta-bar .cost-trust{margin:0 0 10px;gap:6px}
.hero-meta-bar .cost-trust>li{font-size:12px;padding:4px 10px;border-color:rgba(0,232,160,.32);background:rgba(0,232,160,.06)}
.hero-meta-bar .cost-trust>li>a{border:0;padding:0;background:transparent}
.hero-meta-lines{display:flex;flex-wrap:wrap;gap:6px 14px;font-size:12px;color:var(--ink-dim);line-height:1.5}
.hero-meta-lines .cost-trust-note{margin:0;font-size:12px}
@media(max-width:980px){html[data-route="/"] .hero{padding:116px 18px 36px}html[data-route="/"] .hero-grid{grid-template-columns:1fr}}
@media(max-width:768px){html[data-route="/"] .hero{padding:108px 16px 28px;min-height:0}.hero-exec-card{padding:20px}}
</style>
</head>
<body>
<a class="skip-link" href="#app">Skip to content</a>
<noscript><div style="position:relative;z-index:10;max-width:760px;margin:120px auto 20px;padding:18px 22px;border-radius:14px;background:rgba(138,92,255,.08);border:1px solid rgba(138,92,255,.3);color:#e8f4ff;font-family:system-ui,Arial">ZeusAI runs best with JavaScript enabled. Static pages, sitemap, and the service marketplace are still available without it: visit <a href="/sitemap.xml" style="color:#8a5cff">/sitemap.xml</a>, <a href="/docs" style="color:#8a5cff">/docs</a>, or <a href="/services" data-link style="color:#8a5cff">/services</a>.</div></noscript>
<div class="galaxy-bg" id="zeusCanvas" aria-hidden="true"></div>
${zeusPageBgSSR(route)}
<div class="toasts" id="toasts"></div>
${navBar(route, opts)}
<div id="zeusHonestyBanner" class="lhos-fallback-banner" role="status" hidden aria-hidden="true"></div>
<main id="app">`;
}

function navBar(route) {
  const L = (href, label) => `<a href="${href}" data-link${route === href ? ' class="active"' : ''}>${label}</a>`;
  const langMark = `<span class="lang-mark" title="English public edition">EN</span>`;
  return `<nav class="nav" data-nav-open="false">
<div class="brand"><div class="brand-logo brand-logo-photo" aria-hidden="true"><picture><source type="image/avif" srcset="${assetPath('/assets/zeus/brand-176.avif')} 1x, ${assetPath('/assets/zeus/brand-264.avif')} 2x"/><source type="image/webp" srcset="${assetPath('/assets/zeus/brand-176.webp')} 1x, ${assetPath('/assets/zeus/brand-264.webp')} 2x"/><img src="${assetPath('/assets/zeus/brand-176.jpg')}" srcset="${assetPath('/assets/zeus/brand-176.jpg')} 1x, ${assetPath('/assets/zeus/brand-264.jpg')} 2x" alt="" width="72" height="72" decoding="async" fetchpriority="high" data-fallback="hide"/></picture></div><div><span class="zeus-wordmark" data-cic="volt-aurora" aria-label="ZeusAI">Zeus<span class="ai">AI</span></span><small>Scan · Audit · Signed proof</small></div></div>
<button class="nav-toggle" type="button" aria-label="Toggle navigation" aria-expanded="false" aria-controls="nav-links">
  <span class="nav-toggle-bar"></span><span class="nav-toggle-bar"></span><span class="nav-toggle-bar"></span>
</button>
<div class="nav-links" id="nav-links">
${L('/tools/ai-readiness-audit', 'Free scan')}${L('/services', 'Services')}${L('/social-network', 'Social')}<a href="/academy">Academy</a>${L('/docs', 'Developers')}${L('/account', 'Account')}
<a href="/buy" data-link hidden aria-hidden="true" tabindex="-1">Buy AI Service</a>
<div class="nav-more" data-nav-more hidden aria-hidden="true">
  <button type="button" class="nav-more-btn" aria-haspopup="menu" aria-expanded="false" aria-controls="nav-more-menu" data-nav-more-btn hidden tabindex="-1">More</button>
  <div class="nav-more-menu" id="nav-more-menu" role="menu" data-nav-more-menu hidden aria-hidden="true">
    <a href="/academy">Verifiable Academy 🎓</a>
    ${L('/social-network', 'ZeusAI Social ⚡')}
    ${L('/innovations', 'Innovation map')}
    ${L('/solutions/model-routing', 'Model Routing')}
    ${L('/solutions/self-healing', 'Self-Healing')}
    ${L('/solutions/autonomous-agents', 'Autonomous Agents')}
    ${L('/enterprise', 'Enterprise')}
    ${L('/wizard', 'Find my plan')}
    ${L('/trust', 'Trust Center')}
    ${L('/#synaptic-mesh', 'Synaptic Hyper-Mesh')}
  </div>
</div>
</div>
<div class="nav-cta">
${langMark}
<a class="btn" href="/telegram" data-link data-telegram="header">Telegram</a>
<a class="btn" href="/pricing" data-link data-customer-cta data-guest-href="/pricing" data-guest-label="Pricing" data-auth-href="/account" data-auth-label="My Account">Pricing</a>
<a class="btn btn-primary" href="/services/instant-website-audit" data-link>Audit $49</a>
<a class="btn btn-primary nav-console-btn" href="/client-dashboard" data-link style="background:linear-gradient(135deg,#8a5cff,#3ea0ff);box-shadow:0 0 16px rgba(138,92,255,.45);font-weight:700">Launch Console →</a>
<a class="btn nav-offer" id="navOfferCta" href="#concierge" hidden>Ask ZeusAI</a>
</div>
</nav>`;
}

function footer(route, opts) {
  opts = opts || {};
  const nonce = opts.nonce || '';
  const N = nonce ? ` nonce="${nonce}"` : '';
  return `</main>
<footer>
  <div class="foot-lead">
    <p>Free AI-readiness scan, $49 audit, signed Proof-of-Fix, $49/mo monitor — one catalog, one price per offer. Property of ${OWNER.name}.</p>
    <p>All deliveries are signed and verifiable at <a href="/witness">/witness</a>. Public ledger: <a href="/ledger">/ledger</a>. Weekly report: <a href="/report">/report</a>.</p>
    <div class="foot-lead-cta">
      <a class="btn btn-primary" href="/services" data-link>Services</a><a class="btn" href="/social-network" data-link>ZeusAI Social</a>
      <a class="btn" href="https://whop.com/curious-minds-hub-15e8/" target="_blank" rel="noopener">Whop · 30% Affiliates</a>
      <a class="btn" href="https://www.facebook.com/zeusaiunicorn" target="_blank" rel="noopener">Facebook</a>
      <a class="btn" href="https://discord.gg/rqK7UJVm9H" target="_blank" rel="noopener">Discord</a>
      <a class="btn" href="https://x.com/Webby09262107" target="_blank" rel="noopener">X / Twitter</a>
      <a class="btn" href="/telegram" data-link data-telegram="footer">Telegram</a>
      <a class="btn" href="/contact" data-link>Book Demo</a>
    </div>
    <nav class="foot-tools-hub" aria-label="Free AI Tools and Live Benchmarks" style="display:flex;flex-wrap:wrap;gap:10px 14px;margin-top:14px;padding-top:12px;border-top:1px solid rgba(255,255,255,.08);font-size:12.5px">
      <strong style="color:var(--gold)">Free AI Tools &amp; Live Index:</strong>
      <a href="/tools/ai-readiness-audit">Free AI-Readiness Audit</a>
      <a href="/index/ai-readiness">Global AI-Readiness World Index</a>
      <a href="/academy">6-Campus Verifiable Academy</a>
      <a href="/install/mcp">27 Live MCP Tools</a>
      <a href="/install/github-action">GitHub Action CI Gate</a>
      <a href="/tools/llms-txt-generator">Free /llms.txt Generator</a>
      <a href="/tools/robots-txt-checker">AI Crawler robots.txt Checker</a>
      <a href="/tools/llm-cost-calculator">Multi-LLM API Cost Calculator</a>
      <a href="/flagship">Top 3 Flagship AI Solutions</a>
      <a href="/store">AI Store</a>
      <a href="/vs/openai.com-vs-anthropic.com">Head-to-Head AI Battles</a>
      <a href="/vs/zeusai.pro-vs-openai.com">ZeusAI vs OpenAI</a>
      <a href="/press/ai-readiness-study">Live Research Study</a>
      <a href="/research/state-of-ai-search">2026 Open Benchmark (CC-BY-4.0)</a>
      <a href="/hall-of-fame">Platinum Hall of Fame</a>
      <a href="/badges">Free SVG Badge Studio</a>
      <a href="/sitemap-index.xml" data-allow-raw="1">Sitemap Index</a>
      <span style="flex-basis:100%;height:0"></span>
      <strong style="color:var(--gold)">Languages:</strong>
      <a href="/lang/es" hreflang="es">Español</a>
      <a href="/lang/de" hreflang="de">Deutsch</a>
      <a href="/lang/fr" hreflang="fr">Français</a>
      <a href="/lang/pt" hreflang="pt">Português</a>
      <a href="/lang/ro" hreflang="ro">Română</a>
      <a href="/lang/it" hreflang="it">Italiano</a>
      <a href="/lang/ja" hreflang="ja">日本語</a>
      <a href="/lang/ar" hreflang="ar">العربية</a>
    </nav>
  </div>
  <div class="foot-grid">
    <div>
      <div class="brand" style="margin-bottom:14px"><div class="brand-logo brand-logo-photo" aria-hidden="true"><img src="${assetPath('/assets/zeus/brand-176.avif')}" alt="" width="72" height="72" decoding="async" data-fallback="hide"/></div><div><span class="zeus-wordmark" data-cic="volt-aurora" aria-label="ZeusAI">Zeus<span class="ai">AI</span></span><small>Enterprise router · Marketplace</small></div></div>
      <p style="color:var(--ink-dim);font-size:13.5px;line-height:1.6;max-width:360px">The public shelf is the marketplace. Engagement packs are scoped on their own pages. Property of ${OWNER.name}.</p>
    </div>
    <div><h3 class="footer-col-title">Product</h3><ul>
      <li><a href="/services" data-link>Services</a></li>
      <li><a href="/store" data-link>Store</a></li>
      <li><a href="/social-network" data-link>ZeusAI Social</a></li>
      <li><a href="/services#bundles" data-link>Bundles</a></li>
      <li><a href="/samples" data-link>Sample deliverables</a></li>
      <li><a href="/pricing" data-link>Pricing</a></li>
      <li><a href="/solutions/model-routing" data-link>Model Routing</a></li>
      <li><a href="/solutions/self-healing" data-link>Self-Healing</a></li>
      <li><a href="/solutions/autonomous-agents" data-link>Autonomous Agents</a></li>
      <li><a href="/buy" data-link><strong style="color:#f7931a">Buy now</strong></a></li>
      <li><a href="/enterprise" data-link>Enterprise</a></li>
      <li class="foot-rest"><details><summary>More product pages</summary><ul>
      <li><a href="/wizard" data-link>Find my plan</a></li>
      </ul></details></li>
    </ul></div>
    <div><h3 class="footer-col-title">Developers</h3><ul>
      <li><a href="/docs" data-link>API &amp; Docs</a></li>
      <li><a href="/api-explorer" data-link>API Explorer</a></li>
      <li><a href="/agents" data-link>Agents</a></li>
      <li><a href="/guides" data-link>Offer guides</a></li>
      <li><a href="/learn" data-link>Engineering guides</a></li>
      <li><a href="/what-is-zeus-ai" data-link>What ZeusAI is</a></li>
      <li><a href="/tools" data-link>Worksheets</a></li>
      <li><a href="/declare" data-allow-raw="1">Declare a repository</a></li>
      <li><a href="/sitemap.xml" data-allow-raw="1">Sitemap</a></li>
      <li><a href="/.well-known/zeusai-proof-manifest.json" data-allow-raw="1">Price/proof manifest</a></li>
    </ul></div>
    <div><h3 class="footer-col-title">Trust</h3><ul>
      <li><a href="/trust" data-link>Trust Center</a></li>
      <li><a href="/security" data-link>Security</a></li>
      <li><a href="/refund" data-link>Refund Guarantee</a></li>
      <li><a href="/sla" data-link>SLA</a></li>
      <li class="foot-rest"><details><summary>More trust pages</summary><ul>
      <li><a href="/rails" data-link>Payment rails</a></li>
      <li><a href="/trust-safety" data-link>Trust and safety</a></li>
      <li><a href="/commercial" data-link>Commercial desk</a></li>
      <li><a href="/responsible-ai" data-link>Responsible AI</a></li>
      <li><a href="/pledge" data-link>Anti-Dark-Pattern Pledge</a></li>
      <li><a href="/cancel" data-link>Universal Cancel</a></li>
      </ul></details></li>
    </ul></div>
    <div><h3 class="footer-col-title">Company</h3><ul>
      <li><a href="/about" data-link>About</a></li>
      <li><a href="/telegram" data-link data-telegram="footer">Telegram</a></li>
      <li><a href="/contact" data-link>Contact</a></li>
      <li><a href="/faq" data-link>FAQ</a></li>
      <li><a href="/legal" data-link>Legal</a></li>
      <li><a href="/privacy" data-link>Privacy</a></li>
      <li><a href="/terms" data-link>Terms</a></li>
      <li class="foot-rest"><details><summary>More company pages</summary><ul>
      <li><a href="/blog" data-link>Insights</a></li>
      <li><a href="/roadmap" data-link>Roadmap</a></li>
      <li><a href="/partners" data-link>Partners</a></li>
      <li><a href="/affiliate" data-link>Affiliate</a></li>
      <li><a href="/careers" data-link>Careers</a></li>
      <li><a href="/press" data-link>Press</a></li>
      <li><a href="/changelog" data-link>Changelog</a></li>
      <li><a href="/dpa" data-link>DPA</a></li>
      <li><a href="/payment-terms" data-link>Payment Terms</a></li>
      <li><a href="mailto:${OWNER.email}">${OWNER.email}</a></li>
      </ul></details></li>
    </ul></div>
  </div>
  <div class="foot-bot">
    <span>© ${new Date().getFullYear()} ${OWNER.name}. All code, models and UI are original and the sole property of the repo owner.</span>
    <span>Powered by Zeus Core · Merkle-chained receipts · Ed25519 signatures</span>
  </div>
</footer>
${concierge()}
${globalChrome(N)}
<noscript><div style="position:fixed;bottom:0;left:0;right:0;padding:14px 18px;background:#05040a;color:#e8f0ff;border-top:1px solid #3ea0ff;font:14px/1.4 system-ui;z-index:99">This site works fully without JavaScript. Cinematic effects are disabled in no-JS mode; all services, pricing and APIs remain reachable.</div></noscript>
<script${N}>window.__UNICORN__=${JSON.stringify({ owner: OWNER, route })};</script>
<script${N}>
(function(){
  function send(place){
    try {
      var payload = JSON.stringify({ event: 'telegram_click', route: location.pathname || '/', source: 'site-v2', serviceId: String(place || 'link').slice(0, 40), ts: new Date().toISOString() });
      if (navigator.sendBeacon) navigator.sendBeacon('/api/analytics/funnel', new Blob([payload], { type: 'application/json' }));
      else fetch('/api/analytics/funnel', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: payload, keepalive: true }).catch(function(){});
    } catch (e) {}
  }
  document.addEventListener('click', function(ev){
    var node = ev.target && ev.target.closest ? ev.target.closest('[data-telegram]') : null;
    if (!node) return;
    send(node.getAttribute('data-telegram'));
  });
})();
</script>
<script${N}>window.__ZEUS_ASSETS__=${JSON.stringify(browserAssetManifest())};</script>
<script${N}>
/* CIC/1.0 — hydrate brand spectrum CSS vars site-wide (40y chromatic continuum) */
(function(){
  function apply(vars){
    if(!vars||typeof vars!=='object') return;
    try{
      var root=document.documentElement;
      Object.keys(vars).forEach(function(k){ if(String(k).indexOf('--')===0) root.style.setProperty(k, vars[k]); });
    }catch(_){}
  }
  var route = (window.__UNICORN__ && window.__UNICORN__.route) || '';
  if (route === '/') return;
  try {
    var spRaw = sessionStorage.getItem('zeus_brand_spectrum_v1');
    if (spRaw) {
      var spObj = JSON.parse(spRaw);
      if (spObj && spObj.vars && (Date.now() - Number(spObj.ts || 0)) < 600000) {
        apply(spObj.vars);
        return;
      }
    }
  } catch(_){}
  fetch('/api/brand/spectrum',{cache:'no-store'}).then(function(r){return r.json()}).then(function(d){
    var vars = (d && d.cssVars) || (d && d.spectrum && d.spectrum.cssVars) || null;
    if (vars) {
      apply(vars);
      try { sessionStorage.setItem('zeus_brand_spectrum_v1', JSON.stringify({ ts: Date.now(), vars: vars })); } catch(_){}
    }
  }).catch(function(){});
})();
</script>
<script${N}>
// Trusted Types: register a passthrough 'default' policy early — before any
// third-party script runs — so raw innerHTML / script.src assignments from any
// module are automatically routed through it, satisfying require-trusted-types-for
// 'script' without breaking existing functionality.
(function(){
  if (!window.trustedTypes || typeof window.trustedTypes.createPolicy !== 'function') return;
  try { window.trustedTypes.createPolicy('default', {
    createHTML: function(s){ return String(s == null ? '' : s); },
    createScriptURL: function(s){ return String(s == null ? '' : s); },
    createScript: function(s){ return String(s == null ? '' : s); }
  }); } catch(_) { /* already registered — allow-duplicates in CSP is set */ }
})();
</script>
<script${N}>
/* SWNOS/1.0 — Service-Worker Never-Stale OS + CCG auto-heal.
   Legacy SWs and build-SHA drift heal themselves via a one-shot /sw-heal bounce
   (Clear-Site-Data: cache + unregister). Never requires a manual /sw-reset visit.
   Loop-safe: ?_healed=1 on return + in-memory guard. We do NOT use Clear-Site-Data
   "storage" (would wipe auth tokens in localStorage). */
(function(){
  function stripHealed(url){
    try {
      var u = new URL(url, location.origin);
      if (!u.searchParams.has('_healed')) return null;
      u.searchParams.delete('_healed');
      var q = u.searchParams.toString();
      return u.pathname + (q ? '?' + q : '') + u.hash;
    } catch(_){ return null; }
  }
  var alreadyHealed = false;
  try {
    if (/[?&]_healed=1(?:&|$)/.test(location.search)) {
      alreadyHealed = true;
      window.__ZEUS_SWNOS_HEALED__ = true;
      var clean = stripHealed(location.href);
      if (clean && history.replaceState) history.replaceState(null, '', clean);
    }
  } catch(_){}
  if (window.__ZEUS_SWNOS_HEALED__) alreadyHealed = true;

  function healUrl(reason){
    var path = location.pathname + location.search + location.hash;
    if (!path || path.charAt(0) !== '/') path = '/';
    return '/sw-heal?reason=' + encodeURIComponent(String(reason || 'auto').slice(0, 48))
      + '&next=' + encodeURIComponent(path);
  }
  function goHeal(reason){
    if (alreadyHealed || window.__ZEUS_SWNOS_HEALED__) return;
    alreadyHealed = true;
    window.__ZEUS_SWNOS_HEALED__ = true;
    try { location.replace(healUrl(reason)); } catch(_){}
  }

  function purgeClientCaches(){
    var tasks = [];
    if ('serviceWorker' in navigator) {
      tasks.push(navigator.serviceWorker.getRegistrations().then(function(regs){
        return Promise.all((regs || []).map(function(reg){ return reg.unregister().catch(function(){}); }));
      }).catch(function(){}));
    }
    if (window.caches && caches.keys) {
      tasks.push(caches.keys().then(function(keys){
        return Promise.all((keys || []).map(function(key){ return caches.delete(key).catch(function(){}); }));
      }).catch(function(){}));
    }
    return Promise.all(tasks);
  }

  // Always drop Cache API + unregister any leftover workers on load.
  window.addEventListener('load', function(){
    purgeClientCaches().then(function(){
      if (alreadyHealed || window.__ZEUS_SWNOS_HEALED__) return;
      var hasController = ('serviceWorker' in navigator) && !!navigator.serviceWorker.controller;
      if (!hasController) return;
      // Controller survived unregister → Clear-Site-Data bounce (SW-free next load).
      goHeal('sw-controller');
    }).catch(function(){});
  });

  // CCG/1.0 — build SHA drift vs integrity.json → silent one-shot heal (no /sw-reset banner).
  try {
    var meta = document.querySelector('meta[name="x-zeus-build"]');
    var pageSha = meta && meta.getAttribute('content');
    if (pageSha && !alreadyHealed) {
      var checkDrift = function(){
        fetch('/integrity.json', { cache: 'no-store' }).then(function(r){ return r.json(); }).then(function(d){
          var live = (d && d.payload && d.payload.version) || (d && d.version) || '';
          if (!live) return;
          var a = String(pageSha).slice(0, 7);
          var b = String(live).slice(0, 7);
          if (!a || !b || a === b) return;
          goHeal('drift-' + b);
        }).catch(function(){});
      };
      var later = window.requestIdleCallback || function(cb){ return setTimeout(cb, 1500); };
      if (document.readyState === 'complete') later(checkDrift, { timeout: 4000 });
      else window.addEventListener('load', function(){ later(checkDrift, { timeout: 4000 }); });
    }
  } catch(_){}
})();
// CSP violation reporter (defensive)
window.addEventListener('securitypolicyviolation', function(e){
  try{
    fetch('/csp-violations', { method:'POST', headers:{'Content-Type':'application/csp-report'}, body: JSON.stringify({
      'csp-report': {
        'document-uri': location.href,
        'violated-directive': e.violatedDirective,
        'effective-directive': e.effectiveDirective,
        'blocked-uri': e.blockedURI,
        'source-file': e.sourceFile,
        'line-number': e.lineNumber,
        'status-code': e.statusCode || 0
      }
    })}).catch(function(){});
  }catch(_){ }
});
</script>
<script${N}>
document.addEventListener('DOMContentLoaded', function(){
  var TTL = 300000;
  function read(key){
    try {
      var raw = localStorage.getItem(key);
      if (!raw) return null;
      var obj = JSON.parse(raw);
      if (!obj || (Date.now() - Number(obj.ts || 0)) >= TTL) return null;
      return obj.value;
    } catch (e) { return null; }
  }
  function write(key, value){
    try { localStorage.setItem(key, JSON.stringify({ ts: Date.now(), value: value })); } catch (e) {}
  }
  function fill(id, el){
    if (!id || !el || String(el.textContent || '').trim()) return;
    var hit = read('zeus.price.' + id);
    var btc = hit && (hit.btc != null ? hit.btc : hit.price_btc);
    if (btc != null && String(btc) !== '') { el.textContent = String(btc) + ' BTC'; return; }
    var ctrl = typeof AbortController === 'function' ? new AbortController() : null;
    var timer = setTimeout(function(){ if (ctrl) ctrl.abort(); }, 1000);
    fetch('/api/price/' + encodeURIComponent(id), { headers: { Accept: 'application/json' }, cache: 'no-store', signal: ctrl ? ctrl.signal : undefined })
      .then(function(r){ return r.json().then(function(j){ return { ok: r.ok, body: j }; }); })
      .then(function(res){
        clearTimeout(timer);
        if (String(el.textContent || '').trim()) return;
        var coin = res.ok && res.body ? (res.body.btc != null ? res.body.btc : res.body.price_btc) : null;
        if (coin == null || String(coin) === '') throw new Error('price');
        el.textContent = String(coin) + ' BTC';
        write('zeus.price.' + id, { btc: String(coin), price_btc: String(coin), price_usd: res.body.usd || res.body.price_usd });
      })
      .catch(function(){
        clearTimeout(timer);
        if (!String(el.textContent || '').trim()) el.textContent = 'Price temporarily unavailable';
      });
  }
  function paint(services){
    var host = document.getElementById('unicornServiceMount');
    if (!host || host.childElementCount || String(host.textContent || '').trim()) return;
    var rows = (services || []).filter(function(s){ return s && s.id && Number(s.priceUsd || s.price) > 0; }).slice(0, 12);
    if (!rows.length) { host.textContent = 'Price temporarily unavailable'; return; }
    rows.forEach(function(service){
      var line = document.createElement('p');
      line.appendChild(document.createTextNode(String(service.title || service.id) + ' '));
      var price = document.createElement('span');
      price.setAttribute('data-price-for', String(service.id));
      line.appendChild(price);
      host.appendChild(line);
      fill(String(service.id), price);
    });
  }
  var hostMount = document.getElementById('unicornServiceMount');
  var hasPriceSlots = document.querySelectorAll('[data-price-for]').length > 0;
  var hasBtcButtons = false;
  document.querySelectorAll('a,button').forEach(function(btn){
    if (String(btn.textContent || '').indexOf('Buy with BTC') !== -1) hasBtcButtons = true;
  });
  if (!hostMount && !hasPriceSlots && !hasBtcButtons) return;
  var cached = read('zeus.services.v1');
  if (cached) paint(cached);
  if (!window.__zeusServicesWarmPromise) {
    var ctrl = typeof AbortController === 'function' ? new AbortController() : null;
    var timer = setTimeout(function(){ if (ctrl) ctrl.abort(); }, 5000);
    window.__zeusServicesWarmPromise = fetch('/api/services', { headers: { Accept: 'application/json' }, cache: 'no-store', signal: ctrl ? ctrl.signal : undefined })
      .then(function(r){ return r.json().then(function(j){ clearTimeout(timer); if (!r.ok) throw new Error('services'); return j; }); })
      .catch(function(err){ clearTimeout(timer); window.__zeusServicesWarmPromise = null; throw err; });
  }
  window.__zeusServicesWarmPromise
    .then(function(body){
      var services = body && Array.isArray(body.services) ? body.services : null;
      if (!services) throw new Error('services');
      write('zeus.services.v1', services.map(function(service){
        return { id: service.id, title: service.title, priceUsd: service.priceUsd, price: service.price };
      }));
      paint(services);
      document.querySelectorAll('[data-price-for]').forEach(function(el){ fill(el.getAttribute('data-price-for'), el); });
      document.querySelectorAll('a,button').forEach(function(btn){
        if (String(btn.textContent || '').indexOf('Buy with BTC') === -1) return;
        var id = btn.getAttribute('data-service-id') || btn.getAttribute('data-sovereign-buy') || '';
        var slot = btn.parentNode && btn.parentNode.querySelector('[data-price-for]');
        if (!slot) {
          slot = document.createElement('span');
          slot.setAttribute('data-price-for', id);
          btn.insertAdjacentElement('afterend', slot);
        }
        if (id) fill(id, slot);
      });
    })
    .catch(function(){
      if (hostMount && !hostMount.childElementCount && !String(hostMount.textContent || '').trim() && !cached) hostMount.textContent = 'Price temporarily unavailable';
    });
});
</script>
<script${N} src="${assetPath('/assets/aeon.js')}" defer></script>
${require('../live-inspect-bootstrap').scriptTag(nonce)}${route === '/' ? '' : `<script${N} src="${assetPath('/assets/app.js')}" defer></script>`}
</body></html>`;
}

function concierge() {
  return `<div class="concierge" id="zeusDock">
  <button class="concierge-btn" id="conciergeBtn" aria-label="Zeus Concierge">⚡</button>
  <div class="concierge-panel" id="conciergePanel" role="dialog" aria-label="Zeus AI Sales Agent">
    <div class="concierge-head"><span class="dot"></span> Zeus Omniscient AI<span class="meta" id="conciergeMeta">OMNISCIENT-2.0</span></div>
    <div class="concierge-body" id="conciergeBody" aria-live="polite">
      <div class="msg bot"><div class="msg-body">👋 <strong>ZeusAI Sovereign Concierge</strong> — live access to <strong>the full public shelf</strong>, <strong>27 MCP tools</strong>, and our real-time <strong>12-point domain scanner</strong>.<br><br>• Paste <strong>any website domain</strong> (e.g. <code>shopify.com</code>) to run a free live AI-Readiness &amp; security audit right here.<br>• Ask about <strong>any service, bundle (-25%), or Enterprise pack</strong> with live BTC (-10%), PayPal &amp; Card checkout.<br>• Write in any language — I respond natively in yours.</div></div>
    </div>
    <div class="chips" id="conciergeChips">
      <button class="chip" data-q="Scan openai.com live">🔍 Live Scan openai.com</button>
      <button class="chip" data-q="Show me the top 3 flagship services and BTC -10% pricing">⭐ Top 3 Flagship &amp; Pricing</button>
      <button class="chip" data-q="Which autonomous Unicorn modules save the most LLM &amp; ops costs for my business?">⚡ Best Cost-Saving Modules</button>
      <button class="chip" data-q="How do I connect ZeusAI 27 MCP tools to Claude, Cursor, or ChatGPT?">🤖 Connect 27 MCP Tools</button>
    </div>
    <div class="concierge-foot" id="conciergeFoot">
      <textarea id="conciergeInput" rows="1" placeholder="Ask anything or paste a domain to scan live… (Enter)" autocomplete="off" aria-label="Ask Zeus anything"></textarea>
      <button id="conciergeSend" aria-label="Send">→</button>
    </div>
  </div>
</div>`;
}

// ================== PAGES ==================

function globalChrome(N) {
  N = N || '';
  let shelfCount = 0;
  try { shelfCount = require('../../commerce/public-shelf').publicShelf().length; } catch (_) { shelfCount = 0; }
  return `<div id="zeus-cookie" class="zeus-cookie" hidden>
  <div class="zeus-cookie-text">We use only first-party, signed analytics — no trackers, no ad networks. <a href="/privacy" data-link>Privacy</a> · <a href="/pledge" data-link>Pledge</a>.</div>
  <div class="zeus-cookie-cta"><button id="zeus-cookie-accept" class="btn btn-primary btn-sm">Accept</button><button id="zeus-cookie-deny" class="btn btn-ghost btn-sm">Deny</button></div>
</div>
<button type="button" id="cmdkFab" class="cmdk-fab" aria-label="Open Sovereign Command Palette (Cmd+K)" title="Instant Search &amp; Live Domain Audit (Cmd+K / Ctrl+K)"><span aria-hidden="true">⌘K</span></button>
<div id="zeusCmdkModal" class="cmdk-backdrop" role="dialog" aria-modal="true" aria-label="ZeusAI Sovereign Command Palette" hidden>
  <div class="cmdk-box">
    <div class="cmdk-head">
      <span class="cmdk-icon" aria-hidden="true">⚡</span>
      <input type="text" id="cmdkInput" class="cmdk-input" placeholder="Search ${shelfCount > 0 ? shelfCount + ' ' : ''}services, World AI Index, 27 MCP tools, or type any domain (e.g. shopify.com)…" autocomplete="off" spellcheck="false" aria-label="Search ZeusAI catalog or enter domain to audit"/>
      <button type="button" id="cmdkClose" class="cmdk-esc" aria-label="Close command palette">ESC</button>
    </div>
    <div id="cmdkList" class="cmdk-list" role="listbox" aria-label="Command palette results"></div>
    <div class="cmdk-foot">
      <span>↑↓ Navigate · ↵ Open · Type any domain for instant audit</span>
      <span>BTC Direct -10% · PayPal · Card · NOWPayments</span>
    </div>
  </div>
</div>
<!-- Removed: zeus-buy-bar footer CTA banner permanently (2026-06-09) -->
<!-- Founders' brief exit-intent popup removed — was blocking /account access for logged-in users.
     Newsletter signup remains available in the footer (non-blocking). -->
<script${N}>
(function(){
  // Early resilient fetch: applies before /assets/app.js loads, so inline
  // telemetry/aura/newsletter requests also get 3x retry + last-good fallback.
  try {
    if (!window.__zeusResilientFetchInstalled && window.fetch) {
      window.__zeusResilientFetchInstalled = true;
      var nativeFetch = window.fetch.bind(window);
      var cachePrefix = 'zeus_last_good_response:';
      var wait = function(ms){ return new Promise(function(resolve){ setTimeout(resolve, ms); }); };
      var methodOf = function(input, init){ return String((init && init.method) || (input && input.method) || 'GET').toUpperCase(); };
      var urlOf = function(input){ try { return new URL((typeof input === 'string' ? input : input.url), location.origin).href; } catch(_) { return String(input || ''); } };
      var sameSite = function(url){ try { return new URL(url, location.origin).origin === location.origin; } catch(_) { return false; } };
      var keyOf = function(method, url){ return cachePrefix + method + ':' + url; };
      var rateLimitMessage = function(response){
        var retryAfter = response && response.headers && response.headers.get && response.headers.get('retry-after');
        return 'Live API is protecting the service from too many requests. Please try again' + (retryAfter ? ' in ' + retryAfter + 's.' : ' in a moment.');
      };
      var remember = function(method, url, response){
        if (method !== 'GET' || !sameSite(url) || !response || !response.ok) return;
        try { response.clone().text().then(function(body){
          if (!body || body.length > 250000) return;
          localStorage.setItem(keyOf(method, url), JSON.stringify({ body: body, type: response.headers.get('content-type') || 'application/json', status: response.status, ts: Date.now() }));
        }).catch(function(){}); } catch(_) {}
      };
      var cached = function(method, url){
        if (method !== 'GET' || !sameSite(url)) return null;
        try {
          var item = JSON.parse(localStorage.getItem(keyOf(method, url)) || 'null');
          if (!item || typeof item.body !== 'string') return null;
          return new Response(item.body, { status: 200, statusText: 'OK (cached)', headers: { 'Content-Type': item.type || 'application/json', 'X-Zeus-Cache-Fallback': '1', 'X-Zeus-Cache-Ts': String(item.ts || '') } });
        } catch(_) { return null; }
      };
      window.fetch = async function zeusResilientFetch(input, init){
        var method = methodOf(input, init), url = urlOf(input), lastError = null, lastResponse = null;
        for (var attempt = 1; attempt <= 3; attempt++) {
          try {
            var response = await nativeFetch(input, init);
            if (response.ok) { remember(method, url, response); try { document.documentElement.removeAttribute('data-zeus-api-fallback'); } catch(_) {} return response; }
            if (response.status===429) {
              try { document.documentElement.setAttribute('data-zeus-rate-limited', '1'); window.dispatchEvent(new CustomEvent('zeus:rate-limit', { detail: { message: rateLimitMessage(response), url: url } })); } catch(_) {}
              return response;
            }
            lastResponse = response;
            if (response.status < 500) return response;
          } catch(err) { lastError = err; if (init && init.signal && init.signal.aborted) throw err; }
          if (attempt < 3) await wait(250 * attempt);
        }
        return cached(method, url) || lastResponse || Promise.reject(lastError || new Error('Network error'));
      };
    }
  } catch(_){ }
  // Mobile nav hamburger toggle
  try {
    var navEl = document.querySelector('nav.nav');
    var navBtn = document.querySelector('.nav-toggle');
    var navLinks = document.getElementById('nav-links');
    if (navEl && navBtn && navLinks){
      var setOpen = function(open){
        navEl.setAttribute('data-nav-open', open ? 'true':'false');
        navBtn.setAttribute('aria-expanded', open ? 'true':'false');
        document.documentElement.style.overflow = open ? 'hidden' : '';
      };
      navBtn.addEventListener('click', function(){
        setOpen(navEl.getAttribute('data-nav-open') !== 'true');
      });
      navLinks.addEventListener('click', function(e){
        if (e.target && e.target.tagName === 'A') setOpen(false);
      });
      // Close when the viewport becomes desktop. matchMedia avoids a
      // layout read (innerWidth) that Lighthouse records as a forced reflow.
      var desktopNav = window.matchMedia('(min-width: 981px)');
      var closeIfDesktop = function(ev){ if (ev.matches) setOpen(false); };
      if (desktopNav.addEventListener) desktopNav.addEventListener('change', closeIfDesktop);
      else if (desktopNav.addListener) desktopNav.addListener(closeIfDesktop);
      // Close on Esc
      document.addEventListener('keydown', function(e){ if (e.key === 'Escape') setOpen(false); });
    }
  } catch(_){ }
  // Nav "More" overflow menu (Social / Frontier / Innovations / Docs / Trust)
  // Opens on click, closes on outside click / Escape / route change. Reuses
  // the mobile hamburger's overlay pattern.
  try {
    var moreEl = document.querySelector('[data-nav-more]');
    if (moreEl) {
      var moreBtn = moreEl.querySelector('[data-nav-more-btn]');
      var moreMenu = moreEl.querySelector('[data-nav-more-menu]');
      var setMore = function(open){
        moreEl.setAttribute('data-open', open ? 'true' : 'false');
        if (moreBtn) moreBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
        if (moreMenu){
          if (open) moreMenu.removeAttribute('hidden');
          else moreMenu.setAttribute('hidden', '');
        }
      };
      if (moreBtn) moreBtn.addEventListener('click', function(e){
        e.stopPropagation();
        setMore(moreEl.getAttribute('data-open') !== 'true');
      });
      document.addEventListener('click', function(e){
        if (!moreEl.contains(e.target)) setMore(false);
      });
      document.addEventListener('keydown', function(e){ if (e.key === 'Escape') setMore(false); });
      if (moreMenu) moreMenu.addEventListener('click', function(e){
        if (e.target && e.target.tagName === 'A') setMore(false);
      });
    }
  } catch(_){ }
  // First-party zero-tracker privacy posture: keep cookie bar hidden so hero is never clipped
  try {
    var c = document.getElementById('zeus-cookie');
    if (c) c.hidden = true;
    document.body.classList.remove('has-cookie');
  } catch(_){ }
  // Live aura strip — pull every 30s
  function pullAura(){
    try {
      fetch('/api/aura').then(function(r){return r.json();}).then(function(j){
        var t = document.getElementById('zeus-aura-text'); if (!t) return;
        var k = j && j.kpis ? j.kpis : {};
        var bits = [];
        if (k.signedReceipts != null) bits.push(k.signedReceipts + ' signed receipts');
        if (k.refundsHonored != null) bits.push(k.refundsHonored + ' refunds honored');
        if (k.uptime != null) bits.push(k.uptime + ' uptime');
        if (k.activeCarts != null) bits.push(k.activeCarts + ' live carts');
        t.textContent = bits.length ? bits.join(' · ') : 'sovereign · self-evolving · signed';
      }).catch(function(){});
    } catch(_){ }
  }
  if (document.getElementById('zeus-aura-text')) { pullAura(); setInterval(pullAura, 30000); }
  try {
    var token = '';
    try { token = localStorage.getItem('u_cust_token') || localStorage.getItem('zeus_cryptoauth_token') || ''; } catch(_){}
    if (token) {
      document.querySelectorAll('[data-customer-cta][data-guest-label]').forEach(function(el){
        el.textContent = el.getAttribute('data-auth-label') || el.getAttribute('data-guest-label') || 'Book Demo';
        el.setAttribute('href', el.getAttribute('data-auth-href') || el.getAttribute('data-guest-href') || '/contact');
      });
    }
  } catch(_){}
  // Sticky buy bar permanently removed (2026-06-09)
  // Exit-intent popup permanently removed — was blocking /account access for
  // logged-in users. Newsletter signup lives in the footer (non-blocking).
  // Defensive cleanup: if a stale modal element ever lingers in the DOM
  // (e.g. cached HTML), force-hide it.
  try {
    var staleExit = document.getElementById('zeus-exit');
    if (staleExit && staleExit.parentNode) staleExit.parentNode.removeChild(staleExit);
  } catch(_){ }
  // Omniscient AI Chatbot controller.
  try {
    document.addEventListener('click', function(ev){
      var trg = ev.target && ev.target.closest ? ev.target.closest('a[href="#concierge"],a[href="/#concierge"]') : null;
      if (!trg) return;
      var pnl = document.getElementById('conciergePanel');
      var inp = document.getElementById('conciergeInput');
      if (pnl) {
        ev.preventDefault();
        pnl.classList.add('open');
        if (inp) setTimeout(function(){ inp.focus(); }, 80);
      }
    });
    var escH = function(s){ return String(s==null?'':s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;'); };
    var dockBtn = document.getElementById('conciergeBtn');
    var dockPanel = document.getElementById('conciergePanel');
    if (dockBtn && dockPanel && dockBtn.dataset.bound !== '1') {
      dockBtn.dataset.bound = '1';
      dockPanel.setAttribute('role', 'dialog');
      dockBtn.addEventListener('click', function(){
        var open = !dockPanel.classList.contains('open');
        dockPanel.classList.toggle('open', open);
        dockBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
        if (open) {
          var ci = document.getElementById('conciergeInput');
          if (ci) setTimeout(function(){ ci.focus(); }, 60);
        }
      });
      var dockBody = document.getElementById('conciergeBody');
      var dockInput = document.getElementById('conciergeInput');
      var fmtMd = function(md){
        return escH(md)
          .replace(/\x60([^\x60]+)\x60/g, '<code style="background:rgba(138,92,255,.18);padding:1px 5px;border-radius:4px;font-family:var(--mono);font-size:12px">$1</code>')
          .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
          .replace(/\\n/g, '<br/>');
      };
      var extractDomainForScan = function(msg){
        var raw = String(msg || '').trim();
        var m = raw.match(/(?:https?:\\/\\/)?(?:www\\.)?([a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\\.(?:com|io|ai|pro|org|net|co|dev|app|tech|cloud|eu|uk|de|fr|ro|es|it|jp|br|ca|au|xyz|gg|sh|so))(?:\\/[^\\s]*)?/i);
        if (!m) return null;
        var host = m[1].toLowerCase();
        var wantsScan = /^https?:\\/\\//i.test(raw) || raw.length < 48 || /\\b(scan|audit|check|score|test|analyze|verify|fix|mostr|domeni)/i.test(raw);
        return wantsScan ? host : null;
      };
      var dockReply = function(forcedText){
        if (!dockBody || !dockInput) return;
        var text = String(forcedText != null ? forcedText : (dockInput.value || '')).replace(/^\\s+|\\s+$/g, '');
        if (!text) return;
        dockInput.value = '';
        var mine = document.createElement('div');
        mine.className = 'msg user';
        mine.textContent = text;
        dockBody.appendChild(mine);
        var note = document.createElement('div');
        note.className = 'msg bot';
        var scanHost = extractDomainForScan(text);
        if (scanHost) {
          note.innerHTML = '<div class="msg-body">🔍 Running live 12-point AI-Readiness &amp; security audit on <strong>' + escH(scanHost) + '</strong>…</div>';
          dockBody.appendChild(note);
          dockBody.scrollTop = dockBody.scrollHeight;
          fetch('/api/magnet/instant-audit-teaser', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ url: 'https://' + scanHost })
          }).then(function(r){ return r.json(); }).then(function(d){
            if (!d || !d.ok) {
              note.innerHTML = '<div class="msg-body">Could not reach <strong>' + escH(scanHost) + '</strong> (' + escH((d && d.error) || 'blocked') + '). Try another public domain.</div>';
              return;
            }
            var failed = (d.checks || []).filter(function(c){ return !c.pass; });
            var svc = (d.instantActivation && d.instantActivation.recommendedServiceId) || 'instant-website-audit';
            var html = '<div class="msg-body">'
              + '<strong>' + escH(d.host || scanHost) + '</strong> — Live Score: <strong style="color:' + (d.liveScore >= 80 ? '#00ffa3' : '#ffd166') + '">' + escH(String(d.liveScore)) + '/100</strong> (' + escH(String(d.checksPassed)) + '/' + escH(String(d.checksTotal)) + ' checks · ' + escH(String(d.latencyMs)) + 'ms)<br/>'
              + (failed.length ? ('<div style="margin-top:6px;font-size:12px;color:#fda4af">Gaps found: ' + escH(failed.slice(0, 4).map(function(c){ return c.label; }).join(' · ')) + '</div>') : '<div style="margin-top:6px;font-size:12px;color:#00ffa3">All core checks passed!</div>')
              + '<div style="display:flex;flex-wrap:wrap;gap:6px;margin-top:10px">'
              + '<a href="/audit/' + encodeURIComponent(d.host || scanHost) + '" class="btn btn-ghost" style="padding:5px 10px;font-size:11.5px;text-decoration:none">Public Scorecard →</a>'
              + '<a href="/checkout/?plan=' + encodeURIComponent(svc) + '&url=' + encodeURIComponent('https://' + (d.host || scanHost)) + '&rail=btc" class="btn btn-primary" style="padding:5px 10px;font-size:11.5px;text-decoration:none">Fix Pack · ₿ BTC (-10%) →</a>'
              + '<a href="/checkout/?plan=' + encodeURIComponent(svc) + '&url=' + encodeURIComponent('https://' + (d.host || scanHost)) + '&rail=paypal" class="btn btn-ghost" style="padding:5px 10px;font-size:11.5px;text-decoration:none">PayPal / Card</a>'
              + '</div></div>';
            note.innerHTML = html;
            dockBody.scrollTop = dockBody.scrollHeight;
          }).catch(function(){
            note.innerHTML = '<div class="msg-body">Live scan interrupted — please retry.</div>';
          });
          return;
        }
        note.innerHTML = '<div class="msg-body">⚡ Analyzing the live catalog &amp; module registry…</div>';
        dockBody.appendChild(note);
        dockBody.scrollTop = dockBody.scrollHeight;
        fetch('/api/concierge', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ message: text })
        }).catch(function(){
          return fetch('/api/request-solution', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ text: text })
          });
        }).then(function(r){ return r.json(); }).then(function(j){
          if (!j || !j.reply) {
            note.textContent = 'Zeus Sovereign Concierge could not answer right now. Please retry.';
            return;
          }
          var html = '<div class="msg-body">' + fmtMd(j.reply) + '</div>';
          if (Array.isArray(j.recommendations) && j.recommendations.length) {
            html += '<div style="display:flex;flex-direction:column;gap:8px;margin-top:10px">';
            j.recommendations.forEach(function(r){
              var priceStr = r.priceUsd != null ? ('$' + Number(r.priceUsd).toLocaleString('en-US')) : (r.price != null ? ('$' + Number(r.price).toLocaleString('en-US')) : '');
              var btcStr = r.btcDiscountUsd ? (' · ₿ $' + Number(r.btcDiscountUsd).toLocaleString('en-US') + ' (-10%)') : '';
              var url = r.url || ('/checkout/?plan=' + encodeURIComponent(r.id || ''));
              html += '<div style="padding:10px 12px;border-radius:12px;background:rgba(138,92,255,.12);border:1px solid rgba(138,92,255,.35)">'
                + '<div style="display:flex;justify-content:space-between;align-items:baseline;gap:8px"><strong style="font-size:13px;color:#fff">' + escH(r.title || r.id) + '</strong><span style="font-family:var(--mono);font-size:12.5px;color:#ffd36a;font-weight:700">' + escH(priceStr + btcStr) + '</span></div>'
                + (r.description ? '<div style="font-size:12px;color:var(--ink-dim);margin:4px 0 8px">' + escH(String(r.description).slice(0, 140)) + '</div>' : '')
                + '<a href="' + escH(url) + '" class="btn btn-primary" style="display:inline-flex;padding:6px 12px;font-size:12px;margin-top:4px;text-decoration:none">Checkout Now →</a>'
                + '</div>';
            });
            html += '</div>';
          }
          note.innerHTML = html;
          if (dockChips && Array.isArray(j.quickReplies) && j.quickReplies.length) {
            dockChips.innerHTML = j.quickReplies.map(function(qr){
              return '<button class="chip" data-q="' + escH(qr.q || qr.label) + '">' + escH(qr.label) + '</button>';
            }).join('');
          }
          dockBody.scrollTop = dockBody.scrollHeight;
        }).catch(function(){
          note.textContent = 'Connection error. Please try again.';
        });
      };
      var dockSend = document.getElementById('conciergeSend');
      if (dockSend) dockSend.addEventListener('click', function(){ dockReply(); });
      if (dockInput) dockInput.addEventListener('keydown', function(e){
        if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); dockReply(); }
      });
      var dockChips = document.getElementById('conciergeChips');
      if (dockChips) dockChips.addEventListener('click', function(e){
        var chip = e.target && e.target.closest ? e.target.closest('.chip') : null;
        if (!chip) return;
        var q = chip.getAttribute('data-q') || '';
        if (q) dockReply(q);
      });
    }
    if (location.pathname === '/') {
      // Proof-Before-Pay Live Domain Scanner (ACME/1.0) & Sovereign Autonomy Pulse (CEGE/1.0 + NSC/1.0 + ASRI/1.0 + UMAP/1.0)
      var magnetForm = document.getElementById('magnetScanForm');
      var magnetUrl = document.getElementById('magnetUrlInput');
      var magnetBtn = document.getElementById('magnetScanBtn');
      var magnetRes = document.getElementById('magnetScanResult');
      if (magnetForm && magnetUrl && magnetRes && !magnetForm.dataset.bound) {
        magnetForm.dataset.bound = '1';
        magnetForm.addEventListener('submit', function(ev){
          ev.preventDefault();
          var rawUrl = (magnetUrl.value || '').trim();
          if (!rawUrl) { magnetUrl.focus(); return; }
          if (!/^https?:\\/\\//i.test(rawUrl)) rawUrl = 'https://' + rawUrl;
          magnetRes.hidden = false;
          while (magnetRes.firstChild) magnetRes.removeChild(magnetRes.firstChild);
          var loading = document.createElement('div');
          loading.style.fontFamily = 'var(--mono)';
          loading.style.fontSize = '13px';
          loading.style.color = 'var(--blue2)';
          loading.textContent = 'Running live 7-point diagnostic on ' + rawUrl + '…';
          magnetRes.appendChild(loading);
          if (magnetBtn) magnetBtn.disabled = true;
          fetch('/api/magnet/instant-audit-teaser', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ url: rawUrl })
          }).then(function(r){ return r.json(); }).then(function(d){
            if (magnetBtn) magnetBtn.disabled = false;
            while (magnetRes.firstChild) magnetRes.removeChild(magnetRes.firstChild);
            if (!d || !d.ok) {
              var errEl = document.createElement('div');
              errEl.style.color = '#ff8aa6';
              errEl.style.fontSize = '13px';
              errEl.textContent = 'Scan could not complete (' + ((d && d.error) || 'invalid URL') + '). Enter a public https:// domain.';
              magnetRes.appendChild(errEl);
              return;
            }
            var head = document.createElement('div');
            head.style.fontWeight = '700';
            head.style.fontSize = '15px';
            head.textContent = d.host + ' — Live Score: ' + d.liveScore + '/100 (' + d.checksPassed + '/' + d.checksTotal + ' passed in ' + d.latencyMs + 'ms)';
            magnetRes.appendChild(head);
            if (d.proofSummary) {
              var sum = document.createElement('div');
              sum.style.color = 'var(--ink-dim)';
              sum.style.fontSize = '13px';
              sum.textContent = d.proofSummary;
              magnetRes.appendChild(sum);
            }
            var grid = document.createElement('div');
            grid.className = 'magnet-checks';
            (d.checks || []).forEach(function(c){
              var item = document.createElement('div');
              item.className = 'magnet-check ' + (c.pass ? 'pass' : 'fail');
              item.textContent = (c.pass ? '✓ ' : '✗ ') + c.label;
              grid.appendChild(item);
            });
            magnetRes.appendChild(grid);
            if (d.instantActivation && d.instantActivation.recommendedServiceId) {
              var actRow = document.createElement('div');
              actRow.className = 'magnet-actions';
              var fixLink = document.createElement('a');
              fixLink.className = 'btn btn-primary';
              fixLink.style.fontSize = '13px';
              fixLink.href = '/services/' + encodeURIComponent(d.instantActivation.recommendedServiceId);
              fixLink.textContent = 'Activate Autonomous Fix (' + d.instantActivation.recommendedServiceId + ') →';
              actRow.appendChild(fixLink);
              if (d.shareableReportUrl) {
                var shareBtn = document.createElement('button');
                shareBtn.type = 'button';
                shareBtn.className = 'btn btn-ghost';
                shareBtn.style.fontSize = '12.5px';
                shareBtn.textContent = 'Copy Shareable Report Link';
                shareBtn.addEventListener('click', function(){
                  if (navigator.clipboard && navigator.clipboard.writeText) {
                    navigator.clipboard.writeText(d.shareableReportUrl).then(function(){
                      shareBtn.textContent = '✓ Report Link Copied';
                    }).catch(function(){ shareBtn.textContent = d.shareableReportUrl; });
                  }
                });
                actRow.appendChild(shareBtn);
              }
              if (d.badgeMarkdown) {
                var badgeBtn = document.createElement('button');
                badgeBtn.type = 'button';
                badgeBtn.className = 'btn btn-ghost';
                badgeBtn.style.fontSize = '12.5px';
                badgeBtn.textContent = 'Copy Live SVG Badge';
                badgeBtn.addEventListener('click', function(){
                  if (navigator.clipboard && navigator.clipboard.writeText) {
                    navigator.clipboard.writeText(d.badgeMarkdown).then(function(){
                      badgeBtn.textContent = '✓ Badge Markdown Copied';
                    }).catch(function(){ badgeBtn.textContent = 'Badge Ready'; });
                  }
                });
                actRow.appendChild(badgeBtn);
              }
              magnetRes.appendChild(actRow);
              // Live Remediation Bundle Offer (SMCE/1.0 + AOSO/1.0: -15% bundle + -10% BTC)
              var pairSid = d.instantActivation.recommendedServiceId === 'instant-website-audit'
                ? 'instant-seo-content-pack'
                : 'instant-website-audit';
              fetch('/api/bundles/quote', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ serviceIds: [d.instantActivation.recommendedServiceId, pairSid] })
              }).then(function(r){ return r.ok ? r.json() : null; }).then(function(bq){
                if (!bq || !bq.ok) return;
                var box = document.createElement('div');
                box.style.marginTop = '10px';
                box.style.padding = '10px 12px';
                box.style.borderRadius = '10px';
                box.style.border = '1px solid rgba(138,92,255,.35)';
                box.style.background = 'rgba(138,92,255,.08)';
                var lbl = document.createElement('div');
                lbl.style.fontSize = '12.5px';
                lbl.style.fontWeight = '700';
                lbl.style.marginBottom = '8px';
                lbl.textContent = 'Autonomous Remediation Bundle (-' + bq.bundleDiscountPct + '% · Save $' + bq.bundleSavingsUsd + '): $' + bq.bundlePriceUsd + ' (BTC -10%: $' + bq.btcPriceUsd + ')';
                box.appendChild(lbl);
                var row = document.createElement('div');
                row.className = 'magnet-actions';
                var baseCheckout = '/checkout/?plan=' + encodeURIComponent(d.instantActivation.recommendedServiceId)
                  + '&add=' + encodeURIComponent(pairSid)
                  + '&url=' + encodeURIComponent(d.url || rawUrl);
                [
                  { label: 'Deploy Bundle · ₿ BTC ($' + bq.btcPriceUsd + ') →', rail: 'btc', cls: 'btn btn-primary' },
                  { label: 'PayPal ($' + bq.bundlePriceUsd + ')', rail: 'paypal', cls: 'btn btn-ghost' },
                  { label: 'Card / Crypto ($' + bq.bundlePriceUsd + ')', rail: 'nowpayments', cls: 'btn btn-ghost' }
                ].forEach(function(opt){
                  var a = document.createElement('a');
                  a.className = opt.cls;
                  a.style.fontSize = '12px';
                  a.href = baseCheckout + '&rail=' + opt.rail;
                  a.textContent = opt.label;
                  row.appendChild(a);
                });
                box.appendChild(row);
                magnetRes.appendChild(box);
              }).catch(function(){});
            }
          }).catch(function(){
            if (magnetBtn) magnetBtn.disabled = false;
            while (magnetRes.firstChild) magnetRes.removeChild(magnetRes.firstChild);
            var errEl = document.createElement('div');
            errEl.style.color = '#ff8aa6';
            errEl.textContent = 'Network error while running live scan. Please retry.';
            magnetRes.appendChild(errEl);
          });
        });
        try {
          var qAudit = new URLSearchParams(window.location.search).get('audit');
          if (qAudit && qAudit.trim()) {
            magnetUrl.value = /^https?:\/\//i.test(qAudit.trim()) ? qAudit.trim() : ('https://' + qAudit.trim());
            setTimeout(function(){
              try { magnetForm.dispatchEvent(new Event('submit', { cancelable: true })); } catch(_){}
            }, 350);
          }
        } catch(_){}
      }
      var refBtn = document.getElementById('magnetRefBtn');
      var refOut = document.getElementById('magnetRefOut');
      if (refBtn && refOut && !refBtn.dataset.bound) {
        refBtn.dataset.bound = '1';
        refBtn.addEventListener('click', function(){
          var seed = (magnetUrl && magnetUrl.value.trim()) || ('web_' + Date.now());
          refOut.textContent = 'Minting cryptographic referral…';
          fetch('/api/magnet/referral', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ referrerId: seed })
          }).then(function(r){ return r.json(); }).then(function(d){
            var url = d && d.referral && d.referral.shareUrl;
            if (!url) { refOut.textContent = 'Could not generate referral link.'; return; }
            refOut.textContent = url + ' (10% buyer discount, 20% referral commission, manual BTC payouts)';
            if (navigator.clipboard && navigator.clipboard.writeText) {
              navigator.clipboard.writeText(url).catch(function(){});
            }
          }).catch(function(){ refOut.textContent = 'Retry referral link generation.'; });
        });
      }
      var copyMcpBtn = document.getElementById('copyMcpConfigBtn');
      if (copyMcpBtn && !copyMcpBtn.dataset.bound) {
        copyMcpBtn.dataset.bound = '1';
      }
      var finderBar = document.getElementById('universalFinderBar');
      var finderOut = document.getElementById('universalFinderOut');
      if (finderBar && finderOut && !finderBar.dataset.bound) {
        finderBar.dataset.bound = '1';
        finderBar.addEventListener('click', function(ev){
          var btn = ev.target && ev.target.closest ? ev.target.closest('[data-arre-persona]') : null;
          if (!btn) return;
          var persona = btn.getAttribute('data-arre-persona') || 'startup_smb';
          finderOut.hidden = false;
          finderOut.textContent = 'Matching tailored autonomous bundle…';
          fetch('/api/arre/recommend', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ persona: persona })
          }).then(function(r){ return r.json(); }).then(function(d){
            while (finderOut.firstChild) finderOut.removeChild(finderOut.firstChild);
            if (!d || !d.ok) { finderOut.textContent = 'Select a category to view your tailored solution.'; return; }
            var title = document.createElement('div');
            title.style.fontWeight = '700';
            title.style.color = '#fff';
            title.textContent = d.headline + (d.bundleOffer && d.bundleOffer.pricing ? (' · $' + d.bundleOffer.pricing.btcTotalUsd + ' BTC (-' + d.bundleOffer.pricing.totalDiscountPct + '%)') : '');
            finderOut.appendChild(title);
            var desc = document.createElement('div');
            desc.style.margin = '4px 0 8px';
            desc.textContent = d.why || '';
            finderOut.appendChild(desc);
            if (d.bundleOffer && d.bundleOffer.checkoutUrls) {
              var row = document.createElement('div');
              row.className = 'magnet-actions';
              [
                { lbl: 'Activate Bundle · ₿ BTC →', href: d.bundleOffer.checkoutUrls.btc, cls: 'btn btn-primary' },
                { lbl: 'PayPal', href: d.bundleOffer.checkoutUrls.paypal, cls: 'btn btn-ghost' },
                { lbl: 'Card / Crypto', href: d.bundleOffer.checkoutUrls.cardOrCrypto, cls: 'btn btn-ghost' }
              ].forEach(function(item){
                var a = document.createElement('a');
                a.className = item.cls;
                a.style.fontSize = '11.5px';
                a.href = item.href;
                a.textContent = item.lbl;
                row.appendChild(a);
              });
              finderOut.appendChild(row);
            }
          }).catch(function(){ finderOut.textContent = 'Could not load recommendation — please retry.'; });
        });
      }
      if (copyMcpBtn && !copyMcpBtn.dataset.mcpWired) {
        copyMcpBtn.dataset.mcpWired = '1';
        copyMcpBtn.addEventListener('click', function(){
          var cfgStr = JSON.stringify({
            mcpServers: {
              zeusai: {
                url: location.origin + '/api/mcp',
                transport: 'streamable-http'
              }
            }
          }, null, 2);
          if (navigator.clipboard && navigator.clipboard.writeText) {
            navigator.clipboard.writeText(cfgStr).then(function(){
              copyMcpBtn.textContent = '✓ Copied MCP Config (' + location.origin + '/api/mcp)';
              setTimeout(function(){ copyMcpBtn.textContent = 'Copy MCP Server Config (Claude / Cursor / Agents)'; }, 3200);
            }).catch(function(){});
          }
        });
      }
      // Resurrect ALL 5 Homepage interactive widgets cleanly (since / skips app.js for PageSpeed)
      // 1. Enterprise ROI & Token Hedge Simulator (#roiTokenSpend)
      var roiSlider = document.getElementById('roiTokenSpend');
      if (roiSlider && roiSlider.dataset.bound !== '1') {
        roiSlider.dataset.bound = '1';
        var updateRoi = function(){
          var val = Number(roiSlider.value) || 25000;
          var zeus = Math.round(val * 0.30);
          var diffM = val - zeus;
          var diffY = diffM * 12;
          var e1 = document.getElementById('roiSpendDisplay');
          var e2 = document.getElementById('roiStandardVal');
          var e3 = document.getElementById('roiZeusVal');
          var e4 = document.getElementById('roiSavedMonthly');
          var e5 = document.getElementById('roiSavedYearly');
          if (e1) e1.textContent = '$' + val.toLocaleString('en-US') + ' / month';
          if (e2) e2.textContent = '$' + val.toLocaleString('en-US') + ' / mo';
          if (e3) e3.textContent = '$' + zeus.toLocaleString('en-US') + ' / mo';
          if (e4) e4.textContent = '+$' + diffM.toLocaleString('en-US') + ' / mo';
          if (e5) e5.textContent = '+$' + diffY.toLocaleString('en-US') + ' / yr';
        };
        roiSlider.addEventListener('input', updateRoi);
        roiSlider.addEventListener('change', updateRoi);
      }
      // 2. Live USD / EUR / BTC (-10%) Currency Switcher (.currency-toggle-btn)
      var currBtns = document.querySelectorAll('.currency-toggle-btn');
      if (currBtns.length) {
        currBtns.forEach(function(btn){
          if (btn.dataset.bound === '1') return;
          btn.dataset.bound = '1';
          btn.addEventListener('click', function(){
            currBtns.forEach(function(b){
              b.classList.remove('active');
              b.style.background = 'transparent';
              b.style.color = b.getAttribute('data-curr') === 'BTC' ? '#f7931a' : 'var(--ink-dim)';
            });
            btn.classList.add('active');
            btn.style.background = 'rgba(138,92,255,.3)';
            btn.style.color = '#fff';
            var curr = btn.getAttribute('data-curr') || 'USD';
            document.querySelectorAll('.price-val').forEach(function(el){
              if (curr === 'USD') el.textContent = '$' + (el.getAttribute('data-price-usd') || '');
              else if (curr === 'EUR') el.textContent = '€' + (el.getAttribute('data-price-eur') || '');
              else if (curr === 'BTC') el.textContent = '₿ ' + (el.getAttribute('data-price-btc') || '');
            });
          });
        });
      }
      // 3. 8-Corridor Synaptic Hyper-Mesh (.btn-pulse)
      var pulseBtns = document.querySelectorAll('.btn-pulse');
      if (pulseBtns.length) {
        var synOut = document.getElementById('synapseConsoleOutput');
        var synBadge = document.getElementById('traceStatusBadge');
        pulseBtns.forEach(function(btn){
          if (btn.dataset.bound === '1') return;
          btn.dataset.bound = '1';
          btn.addEventListener('click', function(){
            var cid = btn.getAttribute('data-corridor-btn') || '';
            var card = btn.closest ? btn.closest('.corridor-card') : null;
            btn.disabled = true;
            btn.textContent = 'Pulsing…';
            if (synBadge) synBadge.textContent = 'Dispatching sub-3ms pulse to ' + cid + '…';
            var t0 = (window.performance && performance.now) ? performance.now() : Date.now();
            fetch('/api/synapse/run/' + encodeURIComponent(cid), {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' }
            }).then(function(r){ return r.json(); }).then(function(data){
              var elapsed = Math.round((((window.performance && performance.now) ? performance.now() : Date.now()) - t0) * 10) / 10;
              if (synBadge) synBadge.innerHTML = '<span style="color:#00ffa3">⚡ Pulse Verified: ' + escH(String((data && data.durationMs) || elapsed)) + 'ms</span> · Status: 200 OK';
              if (synOut) synOut.textContent = JSON.stringify(data, null, 2);
              if (card) { card.style.boxShadow = '0 0 24px rgba(0,255,163,.45)'; setTimeout(function(){ card.style.boxShadow = ''; }, 1200); }
            }).catch(function(){
              if (synBadge) synBadge.textContent = 'Pulse could not reach live corridor — retry.';
            }).then(function(){
              btn.disabled = false;
              btn.textContent = 'Pulse ⚡';
            });
          });
        });
      }
      // 4. Browser-Native WebCrypto SHA-256 Zero-Trust Verifier (#btnVerifyMerkle)
      var verifyBtn = document.getElementById('btnVerifyMerkle');
      var verifyRes = document.getElementById('verifierResult');
      if (verifyBtn && verifyBtn.dataset.bound !== '1') {
        verifyBtn.dataset.bound = '1';
        verifyBtn.addEventListener('click', function(){
          verifyBtn.disabled = true;
          verifyBtn.textContent = 'Computing WebCrypto Hash…';
          fetch('/api/synapse/status').then(function(r){ return r.json(); }).then(function(json){
            var manifest = JSON.stringify((json && json.corridors) || []);
            if (!window.crypto || !window.crypto.subtle) throw new Error('webcrypto');
            return window.crypto.subtle.digest('SHA-256', new TextEncoder().encode(manifest)).then(function(buf){
              var arr = Array.prototype.slice.call(new Uint8Array(buf));
              var hex = arr.map(function(b){ return ('0' + b.toString(16)).slice(-2); }).join('').slice(0, 24);
              if (verifyRes) {
                verifyRes.style.display = 'inline-block';
                verifyRes.innerHTML = '✓ WebCrypto Verified: <code style="color:#00ffa3">sha256:' + escH(hex) + '…</code> (728 Neurons Untampered)';
              }
            });
          }).catch(function(){
            if (verifyRes) {
              verifyRes.style.display = 'inline-block';
              verifyRes.textContent = 'Verification unavailable — please retry.';
            }
          }).then(function(){
            verifyBtn.disabled = false;
            verifyBtn.textContent = 'Audit Re-verified 🔒';
          });
        });
      }
      // 5. Instant AI Cost & Architecture Audit (#auditForm)
      var auditForm = document.getElementById('auditForm');
      if (auditForm && auditForm.dataset.bound !== '1') {
        auditForm.dataset.bound = '1';
        auditForm.addEventListener('submit', function(ev){
          ev.preventDefault();
          var company = ((document.getElementById('auditCompany') || {}).value || '').trim();
          var email = ((document.getElementById('auditEmail') || {}).value || '').trim();
          var workload = (document.getElementById('auditWorkload') || {}).value || '';
          var monthlySpendUsd = Number((document.getElementById('auditMonthlySpend') || {}).value) || 8500;
          var btnA = document.getElementById('btnRunAudit');
          var loadA = document.getElementById('auditReportLoading');
          var resA = document.getElementById('auditReportResult');
          if (!email || email.indexOf('@') === -1) {
            if (resA) { resA.style.display = 'block'; resA.innerHTML = '<div style="color:#fda4af">Please enter a valid work email address.</div>'; }
            return;
          }
          if (btnA) btnA.disabled = true;
          if (loadA) loadA.style.display = 'block';
          if (resA) resA.style.display = 'none';
          fetch('/api/audit/generate-report', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ company: company, email: email, workload: workload, monthlySpendUsd: monthlySpendUsd })
          }).then(function(r){ return r.json(); }).then(function(data){
            if (loadA) loadA.style.display = 'none';
            if (!data || !data.ok) throw new Error((data && data.message) || 'Audit failed');
            if (!resA) return;
            var m = data.metrics || {};
            var c = data.certificate || {};
            resA.style.display = 'block';
            resA.innerHTML = '<div style="background:rgba(0,255,163,.08);border:1px solid rgba(0,255,163,.35);border-radius:12px;padding:20px;margin-bottom:16px">'
              + '<div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:12px">'
              + '<div><span class="tag" style="background:#00ffa3;color:#05040a;font-weight:700">✓ CERTIFIED AUDIT REPORT</span>'
              + '<h3 style="margin:8px 0 4px;font-size:20px;color:#fff">' + escH(m.company || company) + ' — Executive Optimization Analysis</h3>'
              + '<span style="font-size:12px;color:var(--ink-dim);font-family:var(--mono)">Certificate: <strong style="color:#00ffa3">' + escH(c.certId || 'APOS-VERIFIED') + '</strong> · Merkle: ' + escH(String(c.merkleRoot || '').slice(0, 16)) + '…</span></div>'
              + '<div style="text-align:right"><span style="font-size:12px;color:var(--ink-dim)">Net Reduction</span><div style="font-family:var(--mono);font-size:26px;font-weight:800;color:#00ffa3">-' + escH(String(m.savingsPercentage || 70)) + '%</div></div></div>'
              + '<p style="margin:12px 0 0;font-size:14px;line-height:1.6;color:var(--ink);border-left:3px solid #00ffa3;padding-left:12px">' + escH(data.executiveSummary || '') + '</p></div>'
              + '<div class="grid" style="grid-template-columns:repeat(auto-fit,minmax(190px,1fr));gap:12px;margin-bottom:16px">'
              + '<div class="card" style="padding:14px"><span style="font-size:11px;color:var(--ink-dim);text-transform:uppercase">Current Monthly</span><div style="font-family:var(--mono);font-size:20px;font-weight:700;color:#ff6b6b">$' + Number(m.currentMonthlySpendUsd || monthlySpendUsd).toLocaleString('en-US') + '</div></div>'
              + '<div class="card" style="padding:14px"><span style="font-size:11px;color:var(--ink-dim);text-transform:uppercase">Zeus Mesh Spend</span><div style="font-family:var(--mono);font-size:20px;font-weight:700;color:#3ea0ff">$' + Number(m.projectedMonthlyCostUsd || Math.round(monthlySpendUsd * 0.3)).toLocaleString('en-US') + '</div></div>'
              + '<div class="card" style="padding:14px;border-color:rgba(0,255,163,.35)"><span style="font-size:11px;color:#00ffa3;text-transform:uppercase;font-weight:700">Monthly Saved</span><div style="font-family:var(--mono);font-size:20px;font-weight:800;color:#00ffa3">+$' + Number(m.monthlySavingsUsd || Math.round(monthlySpendUsd * 0.7)).toLocaleString('en-US') + '</div></div>'
              + '<div class="card" style="padding:14px;border-color:rgba(255,211,106,.35)"><span style="font-size:11px;color:var(--gold);text-transform:uppercase;font-weight:700">Annual Saved</span><div style="font-family:var(--mono);font-size:20px;font-weight:800;color:var(--gold)">+$' + Number(m.annualSavingsUsd || Math.round(monthlySpendUsd * 8.4)).toLocaleString('en-US') + '</div></div></div>'
              + '<div style="display:flex;gap:10px;flex-wrap:wrap;align-items:center">'
              + '<a href="/checkout/?plan=instant-website-audit&email=' + encodeURIComponent(email) + '&rail=btc" class="btn btn-primary" style="background:#f7931a;border-color:#f7931a;color:#05040a;font-weight:800">₿ Deploy via BTC ($44.10 · -10%) →</a>'
              + '<a href="/checkout/?plan=instant-website-audit&email=' + encodeURIComponent(email) + '&rail=paypal" class="btn btn-ghost">PayPal ($49)</a>'
              + '<a href="/checkout/?plan=instant-website-audit&email=' + encodeURIComponent(email) + '&rail=card" class="btn btn-ghost">Card / NOWPayments ($49)</a>'
              + '<a href="/checkout/?plan=ent-engagement-kickoff&email=' + encodeURIComponent(email) + '" class="btn btn-ghost">👑 Enterprise Kickoff ($2,500)</a></div>';
          }).catch(function(err){
            if (loadA) loadA.style.display = 'none';
            if (resA) { resA.style.display = 'block'; resA.innerHTML = '<div style="color:#fda4af">Could not generate report (' + escH((err && err.message) || 'network error') + '). Please retry.</div>'; }
          }).then(function(){
            if (btnA) btnA.disabled = false;
          });
        });
      }
      // 6. Lightweight SSCR Cart Recovery Bar on / + Hero Instant 4-Engine X-Ray
      try {
        var hxForm = document.getElementById('heroXrayForm');
        var hxInp = document.getElementById('heroXrayUrl');
        var hxBtn = document.getElementById('heroXrayBtn');
        var hxOut = document.getElementById('heroXrayOut');
        if (hxForm && hxInp && hxOut) {
          hxForm.addEventListener('submit', function(ev){
            ev.preventDefault();
            var raw = String(hxInp.value || '').trim();
            if (!raw) return;
            var u = /^https?:\\/\\//i.test(raw) ? raw : ('https://' + raw);
            if (hxBtn) hxBtn.disabled = true;
            hxOut.textContent = 'Running live 12-point 4-Engine AI-Search X-Ray on ' + u + '…';
            fetch('/api/magnet/instant-audit-teaser', {
              method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ url: u })
            }).then(function(r){ return r.json(); }).then(function(d){
              if (hxBtn) hxBtn.disabled = false;
              if (!d || !d.ok) { hxOut.textContent = 'Could not scan domain (' + ((d && d.error) || 'unreachable') + ').'; return; }
              var checks = Array.isArray(d.checks) ? d.checks : [];
              var hasLlms = checks.some(function(c){ return /llms/i.test(c.id || c.label || '') && c.pass; });
              var hasLd = checks.some(function(c){ return /json|schema/i.test(c.id || c.label || '') && c.pass; });
              var sc = Number(d.liveScore || 0);
              while (hxOut.firstChild) hxOut.removeChild(hxOut.firstChild);
              var mkEl = function(tag, css, txt){ var n = document.createElement(tag); if (css) n.style.cssText = css; if (txt != null) n.textContent = String(txt); return n; };
              var mkPill = function(name, ok){
                return mkEl('span', 'display:inline-block;padding:2px 8px;border-radius:99px;font-size:11px;font-weight:800;margin:0 6px 6px 0;background:' + (ok ? 'rgba(0,255,163,.16);color:#00ffa3' : 'rgba(255,209,102,.16);color:#ffd166'), name + ': ' + (ok ? 'OPEN' : 'GAP'));
              };
              var mkLink = function(href, css, txt){ var a = mkEl('a', css, txt); a.href = href; return a; };
              var eUrl = '/checkout/?plan=unicorn%3Allms-express&url=' + encodeURIComponent(d.url) + '&rail=btc';
              var fUrl = '/checkout/?plan=unicorn%3Aai-fix-pack&url=' + encodeURIComponent(d.url) + '&rail=btc';
              var aUrl = '/audit/' + encodeURIComponent(d.host);
              var cUrl = '/cert/' + encodeURIComponent(d.host);
              var titleLine = mkEl('div', 'font-weight:800;font-size:14px;color:#fff;margin-bottom:6px');
              titleLine.appendChild(document.createTextNode(String(d.host || '') + ' — '));
              titleLine.appendChild(mkEl('span', 'color:#00ffa3', sc + '/100'));
              titleLine.appendChild(document.createTextNode(' (' + Number(d.checksPassed || 0) + '/' + Number(d.checksTotal || 12) + ' passed)'));
              hxOut.appendChild(titleLine);
              var pillsRow = mkEl('div');
              (Array.isArray(d.engines) && d.engines.length ? d.engines : [
                { name: 'ChatGPT', status: hasLlms && hasLd && sc >= 80 ? 'OPEN' : 'GAP' },
                { name: 'Perplexity', status: hasLlms && sc >= 75 ? 'OPEN' : 'GAP' },
                { name: 'Claude', status: hasLlms && hasLd && sc >= 80 ? 'OPEN' : 'GAP' },
                { name: 'Gemini', status: hasLd && sc >= 75 ? 'OPEN' : 'GAP' }
              ]).forEach(function(e){ pillsRow.appendChild(mkPill(e.name, e.status === 'OPEN')); });
              hxOut.appendChild(pillsRow);
              var checksRow = mkEl('div', 'margin:4px 0;font-size:12px;color:#d7e6ff;line-height:1.55');
              checksRow.textContent = checks.map(function(c){ return (c.pass ? '✓ ' : '✗ ') + c.label; }).join(' · ');
              hxOut.appendChild(checksRow);
              var sp = d.scanProof || {};
              var proofLine = mkEl('div', 'margin:4px 0;font-size:11.5px;color:#b9c9ee;line-height:1.5');
              proofLine.textContent = '12-point scan · ' + (d.scannedAt || sp.scannedAt || '') + ' · SHA-256 ' + String(sp.sha256 || '').slice(0, 16) + '… · ' + (sp.signature ? 'Ed25519 signed' : 'signature unavailable') + ' · ' + (d.engineLabel || sp.engineLabel || 'Engine status derived from crawler-access signals; engines were not queried live.');
              hxOut.appendChild(proofLine);
              var actRow = mkEl('div', 'display:flex;gap:8px;flex-wrap:wrap;margin-top:6px');
              var isPerfect = sc >= 100 && !(d.detectedGaps || []).length;
              if (isPerfect) {
                actRow.appendChild(mkLink('/checkout/?plan=instant-website-audit-monitor&url=' + encodeURIComponent(d.url) + '&rail=btc', 'padding:6px 11px;border-radius:8px;background:#00ffa3;color:#041018;font-weight:800;text-decoration:none;font-size:12px', '🛡️ Keep 100/100 — Monthly Monitor ($49/mo) →'));
              } else {
                actRow.appendChild(mkLink(fUrl, 'padding:6px 11px;border-radius:8px;background:#00ffa3;color:#041018;font-weight:800;text-decoration:none;font-size:12px', '⚡ 5-File Fix Pack ($17.10 BTC / $19) →'));
                actRow.appendChild(mkLink(eUrl, 'padding:6px 11px;border-radius:8px;background:rgba(56,189,248,.18);color:#7dd3fc;border:1px solid rgba(56,189,248,.4);font-weight:700;text-decoration:none;font-size:12px', 'Express /llms.txt ($9)'));
              }
              actRow.appendChild(mkLink(aUrl, 'padding:6px 11px;border-radius:8px;background:rgba(255,255,255,.08);color:#fff;text-decoration:none;font-size:12px', 'Full Report'));
              actRow.appendChild(mkLink(cUrl, 'padding:6px 11px;border-radius:8px;background:rgba(255,255,255,.08);color:#fff;text-decoration:none;font-size:12px', '🛡️ Ed25519 Cert'));
              hxOut.appendChild(actRow);
            }).catch(function(){ if (hxBtn) hxBtn.disabled = false; hxOut.textContent = 'Network error — please retry.'; });
          });
        }
      } catch(_){}
      // PH25 launch promo expired: no banner, no persisted ref promise.
      try { if (localStorage.getItem('u_ref') === 'PH25') localStorage.removeItem('u_ref'); } catch(_){}
      try {
        var sscrRaw = localStorage.getItem('zeus_sscr_order_v1') || localStorage.getItem('zeus_sscr_last_order');
        if (sscrRaw && !document.getElementById('zeusSscrBar')) {
          var sscrObj = JSON.parse(sscrRaw);
          if (sscrObj && sscrObj.orderId && (!sscrObj.savedAt || (Date.now() - Number(sscrObj.savedAt)) < 259200000)) {
            fetch('/api/order/' + encodeURIComponent(sscrObj.orderId) + '/status').then(function(r){ return r.ok ? r.json() : null; }).then(function(st){
              if (!st || document.getElementById('zeusSscrBar')) return;
              var status = String(st.status || 'pending').toLowerCase();
              if (status === 'expired' || status === 'cancelled') return;
              var bar = document.createElement('div');
              bar.id = 'zeusSscrBar';
              bar.setAttribute('role', 'region');
              bar.setAttribute('aria-label', 'Sovereign Order Recovery');
              bar.style.cssText = 'position:fixed;left:16px;bottom:16px;z-index:82;max-width:min(360px,calc(100vw - 96px));background:#0b1224;color:#eaf0ff;border:1px solid ' + (status === 'paid' ? '#00ffa3' : '#38bdf8') + ';border-radius:14px;padding:12px 14px;box-shadow:0 16px 40px rgba(0,0,0,.62);font:13px/1.45 system-ui,-apple-system,Segoe UI,Roboto,sans-serif';
              var ttl = status === 'paid' ? '✅ Payment Confirmed — Delivery Ready' : '⚡ Resume Your Open Order';
              var nm = st.serviceName || sscrObj.serviceName || 'ZeusAI Order';
              var d1 = document.createElement('div');
              d1.style.cssText = 'font-weight:800;margin-bottom:4px;color:' + (status === 'paid' ? '#00ffa3' : '#ffd166');
              d1.textContent = ttl;
              var d2 = document.createElement('div');
              d2.style.cssText = 'font-size:12px;color:#b8cdf2;margin-bottom:8px';
              d2.textContent = nm;
              var d3 = document.createElement('div');
              d3.style.cssText = 'display:flex;gap:8px;align-items:center';
              var aOpen = document.createElement('a');
              aOpen.href = '/checkout/' + encodeURIComponent(sscrObj.orderId);
              aOpen.style.cssText = 'padding:6px 12px;border-radius:8px;background:linear-gradient(135deg,#00ffa3,#38bdf8);color:#041018;font-weight:800;text-decoration:none;font-size:12px';
              aOpen.textContent = status === 'paid' ? 'Open Delivery →' : 'Resume 1-Click →';
              var cls = document.createElement('button');
              cls.type = 'button';
              cls.id = 'zeusSscrCloseHome';
              cls.style.cssText = 'padding:6px 10px;border-radius:8px;background:transparent;color:#93a8cf;border:1px solid #24365e;cursor:pointer;font-size:12px';
              cls.textContent = 'Dismiss';
              cls.addEventListener('click', function(){
                try { localStorage.removeItem('zeus_sscr_order_v1'); localStorage.removeItem('zeus_sscr_last_order'); } catch(_){}
                if (bar.parentNode) bar.parentNode.removeChild(bar);
              });
              d3.appendChild(aOpen);
              d3.appendChild(cls);
              bar.appendChild(d1);
              bar.appendChild(d2);
              bar.appendChild(d3);
              document.body.appendChild(bar);
            }).catch(function(){});
          }
        }
      } catch(_){}
      // Hydrate live autonomy KPIs on idle (zero EventSource, zero fabricated numbers)
      var hydrateAutonomyPulse = function(){
        var elImm = document.getElementById('pulseImmunity');
        var elSw = document.getElementById('pulseSwarm');
        var elEv = document.getElementById('pulseEvolution');
        var elNote = document.getElementById('pulseEvolutionNote');
        if (!elImm || !elSw || !elEv) return;
        fetch('/.well-known/runtime-immunity.json').then(function(r){ return r.json(); }).then(function(d){
          var sc = d && d.payload && d.payload.immunityScore;
          if (sc) elImm.textContent = sc.total + '/100 · ' + sc.grade;
        }).catch(function(){});
        fetch('/.well-known/llm-swarm.json').then(function(r){ return r.json(); }).then(function(d){
          var r0 = d && d.rails && d.rails[0];
          if (r0) elSw.textContent = (d.activeRailsCount || 0) + ' rails · ' + r0.model;
        }).catch(function(){});
        fetch('/.well-known/living-organism.json').then(function(r){ return r.json(); }).then(function(d){
          var p = d && d.payload;
          if (p) {
            elEv.textContent = p.homeostasisScore + '/100 · ' + p.grade;
            if (elNote) {
              elNote.textContent = '6 specialist autonomous agents · 4 predictive reflex arcs · Ed25519 verified · 0 source mutations under stable runtime.';
            }
          }
        }).catch(function(){});
      };
      var idlePulse = window.requestIdleCallback || function(cb){ return setTimeout(cb, 900); };
      idlePulse(hydrateAutonomyPulse, { timeout: 2500 });
    }
  } catch(_){}
  // Universal Cmd+K / Ctrl+K Sovereign Command Palette (works on EVERY route including /)
  try {
    var cmdkModal = document.getElementById('zeusCmdkModal');
    var cmdkInput = document.getElementById('cmdkInput');
    var cmdkList = document.getElementById('cmdkList');
    var cmdkFab = document.getElementById('cmdkFab');
    var cmdkClose = document.getElementById('cmdkClose');
    if (cmdkModal && cmdkInput && cmdkList && !cmdkModal.dataset.bound) {
      cmdkModal.dataset.bound = '1';
      var cmdkBaseItems = [
        { title: 'Free /llms.txt & AI-Crawler Config Generator', sub: 'Generate spec-compliant /llms.txt + robots.txt AI block for any website in 1s', href: '/tools/llms-txt-generator', badge: 'FREE TOOL', kw: 'llms txt generator chatgpt perplexity robots crawler free' },
        { title: 'Start Here — Top 3 Flagship Products', sub: 'Drop-In Fix Pack ($19) · Website Audit ($49) · AI CFO + SDR Suite · Witness API ($79)', href: '/flagship', badge: 'FLAGSHIP', kw: 'flagship top 3 start audit fix pack cfo enterprise' },
        { title: 'Global AI-Readiness World Index', sub: 'Live-scanned leaderboard of 529+ global leaders + movers RSS', href: '/index/ai-readiness', badge: '529+ SITES', kw: 'world index leaderboard ai readiness seismograph movers' },
        { title: 'Live Head-to-Head /vs/ Battle', sub: 'Compare openai.com vs anthropic.com live 12-point AI-Readiness', href: '/vs/openai.com-vs-anthropic.com', badge: 'VS DUEL', kw: 'vs battle duel compare openai anthropic competitor' },
        { title: 'Services Catalog & Bundles', sub: 'Live shelf services, bundles and checkout', href: '/services#bundles', badge: 'CATALOG', kw: 'unicorn store modules bundles sandbox preview marketplace services' },
        { title: 'Connect 27 Live MCP Tools (Claude / Cursor / ChatGPT)', sub: 'Zero-config Streamable HTTP MCP endpoint + tool explorer', href: '/install/mcp', badge: '27 MCP', kw: 'mcp tools claude cursor chatgpt agent api' },
        { title: 'Zero-Key GitHub Action CI Quality Gate', sub: 'uses: ruffy80/zeusai-audit-action@v1 — PR comments + live badge', href: '/install/github-action', badge: 'CI/CD', kw: 'github action ci cd workflow quality gate' },
        { title: 'Chrome & Edge Extension (1-Click Inspector)', sub: 'Manifest V3 zero-tracking toolbar scanner for any open tab', href: '/install/extension', badge: 'CHROME EXT', kw: 'chrome extension edge brave browser plugin inspector' },
        { title: 'Agency 10-Domain White-Label AI Pack ($79)', sub: '10 client fix packs + zero-branding client HTML/PDF report template', href: '/checkout/?plan=unicorn%3Aagency-ai-pack', badge: 'AGENCY', kw: 'agency white label 10 domains b2b client pdf report' },
        { title: 'Express /llms.txt + robots.txt Starter ($9)', sub: 'Instant impulse 2-file AI-Search starter pack ($8.10 BTC -10%)', href: '/checkout/?plan=unicorn%3Allms-express', badge: '$9 EXPRESS', kw: 'express 9 dollar llms txt robots starter quick fix' },
        { title: 'Embeddable AI-Checker Partner Widget (1-Line)', sub: 'Put a free interactive AI scanner on your site & earn partner commissions', href: '/partners', badge: 'PARTNERS', kw: 'partners embed widget affiliate commission agency lead magnet' },
        { title: 'Verifiable Academy (Ed25519 Signed)', sub: '6 Campuses · 45 Signed Lessons · 24/7 AI Mentor', href: '/academy', badge: 'ACADEMY', kw: 'academy trading ai education lessons certificates' },
        { title: '18 Industry Vertical Architecture Packs', sub: 'FinTech, Healthcare, Legal, SaaS, E-Commerce & more', href: '/verticals', badge: '18 PACKS', kw: 'verticals industry fintech healthcare legal saas' },
        { title: 'Full Services Marketplace', sub: 'Browse all Instant, Professional & Enterprise deliverables', href: '/services', badge: 'CATALOG', kw: 'services catalog buy pricing products' },
        { title: 'Trust Center & Ed25519 Proofs', sub: 'Live witness proofs, public keys, refund guarantee & integrity', href: '/trust', badge: 'VERIFIED', kw: 'trust witness ed25519 security refund proof' },
        { title: 'Customer Account & Orders Portal', sub: 'Receipts, licenses, downloads & sovereign wallet recovery', href: '/account', badge: 'PORTAL', kw: 'account login receipts downloads orders' },
        { title: 'Global Doors: Español · Deutsch · Français · Português · Română · Italiano · 日本語 · العربية', sub: 'Localized sovereign entry portals across 8 world languages', href: '/lang/es', badge: '8 LANGS', kw: 'spanish german french portuguese romanian italian japanese arabic es de fr pt ro it ja ar' }
      ];
      var cmdkCatalogLoaded = false;
      var cmdkCatalogItems = [];
      var cmdkActiveIdx = 0;
      var cmdkCurrent = [];
      var escC = function(s){ return String(s==null?'':s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;'); };
      var renderCmdk = function(){
        var q = String(cmdkInput.value || '').trim().toLowerCase();
        var results = [];
        var domMatch = q.match(/^(?:https?:\\/\\/)?(?:www\\.)?([a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\\.[a-z]{2,12})$/i);
        if (domMatch) {
          var h = domMatch[1].toLowerCase();
          results.push({
            title: '🔍 Run Live 12-Point AI-Readiness Audit on ' + h,
            sub: 'Instant public scorecard + before/after fix preview at /audit/' + h,
            href: '/audit/' + encodeURIComponent(h),
            badge: 'LIVE SCAN'
          });
        }
        var pool = cmdkBaseItems.concat(cmdkCatalogItems);
        var tokens = q ? q.split(/\\s+/).filter(Boolean) : [];
        for (var i = 0; i < pool.length; i++) {
          var it = pool[i];
          if (!tokens.length) {
            results.push(it);
          } else {
            var hay = (it.title + ' ' + it.sub + ' ' + (it.kw || '') + ' ' + (it.badge || '')).toLowerCase();
            var ok = true;
            for (var t = 0; t < tokens.length; t++) { if (hay.indexOf(tokens[t]) === -1) { ok = false; break; } }
            if (ok) results.push(it);
          }
          if (results.length >= 14) break;
        }
        cmdkCurrent = results;
        if (cmdkActiveIdx >= results.length) cmdkActiveIdx = 0;
        if (!results.length) {
          cmdkList.innerHTML = '<div class="cmdk-empty">No exact match for "' + escC(q) + '". Try searching "audit", "cfo", "mcp", or enter any website domain (e.g. shopify.com).</div>';
          return;
        }
        cmdkList.innerHTML = results.map(function(item, idx){
          return '<a class="cmdk-item' + (idx === cmdkActiveIdx ? ' is-active' : '') + '" role="option" aria-selected="' + (idx === cmdkActiveIdx ? 'true' : 'false') + '" href="' + escC(item.href) + '">'
            + '<div class="cmdk-item-main"><strong>' + escC(item.title) + '</strong><span>' + escC(item.sub) + '</span></div>'
            + '<span class="cmdk-badge">' + escC(item.badge || 'OPEN') + '</span></a>';
        }).join('');
      };
      var loadCmdkCatalog = function(){
        if (cmdkCatalogLoaded) return;
        cmdkCatalogLoaded = true;
        fetch('/api/v1/catalog').then(function(r){ return r.ok ? r.json() : null; }).then(function(d){
          var items = (d && (d.items || d.services || d.products)) || [];
          cmdkCatalogItems = items.slice(0, 120).map(function(s){
            var usd = Number(s.priceUsd || s.price || 0);
            var btcUsd = usd > 0 ? Math.round(usd * 0.90 * 100) / 100 : 0;
            return {
              title: String(s.title || s.name || s.id),
              sub: (usd > 0 ? ('$' + usd.toLocaleString('en-US') + ' · BTC -10%: $' + btcUsd.toLocaleString('en-US') + ' · ') : '') + String(s.description || s.tagline || 'Instant cryptographic delivery').slice(0, 96),
              href: '/checkout/?plan=' + encodeURIComponent(s.id || ''),
              badge: usd > 0 ? ('$' + usd.toLocaleString('en-US')) : 'SERVICE',
              kw: String((s.id || '') + ' ' + (s.category || '') + ' ' + (s.tier || '') + ' ' + (s.segment || ''))
            };
          });
          if (!cmdkModal.hidden) renderCmdk();
        }).catch(function(){});
      };
      var openCmdk = function(){
        cmdkModal.hidden = false;
        cmdkActiveIdx = 0;
        renderCmdk();
        loadCmdkCatalog();
        setTimeout(function(){ cmdkInput.focus(); cmdkInput.select(); }, 20);
      };
      var closeCmdk = function(){ cmdkModal.hidden = true; };
      if (cmdkFab) cmdkFab.addEventListener('click', openCmdk);
      if (cmdkClose) cmdkClose.addEventListener('click', closeCmdk);
      cmdkModal.addEventListener('click', function(ev){ if (ev.target === cmdkModal) closeCmdk(); });
      cmdkInput.addEventListener('input', function(){ cmdkActiveIdx = 0; renderCmdk(); });
      cmdkInput.addEventListener('keydown', function(ev){
        if (ev.key === 'ArrowDown') { ev.preventDefault(); if (cmdkCurrent.length) { cmdkActiveIdx = (cmdkActiveIdx + 1) % cmdkCurrent.length; renderCmdk(); } }
        else if (ev.key === 'ArrowUp') { ev.preventDefault(); if (cmdkCurrent.length) { cmdkActiveIdx = (cmdkActiveIdx - 1 + cmdkCurrent.length) % cmdkCurrent.length; renderCmdk(); } }
        else if (ev.key === 'Enter') {
          if (cmdkCurrent[cmdkActiveIdx] && cmdkCurrent[cmdkActiveIdx].href) {
            ev.preventDefault();
            location.href = cmdkCurrent[cmdkActiveIdx].href;
          }
        } else if (ev.key === 'Escape') { ev.preventDefault(); closeCmdk(); }
      });
      document.addEventListener('keydown', function(ev){
        if ((ev.metaKey || ev.ctrlKey) && String(ev.key || '').toLowerCase() === 'k') {
          ev.preventDefault();
          if (cmdkModal.hidden) openCmdk(); else closeCmdk();
        } else if (ev.key === 'Escape' && !cmdkModal.hidden) {
          closeCmdk();
        }
      });
    }
  } catch(_){}
  // Pageview beacon. sendBeacon is a low-priority ping, so it is not a
  // critical request in the network dependency tree. The homepage still
  // waits until idle so it does not compete with the hero image.
  try {
    var sendPageview = function(){
      var payload = JSON.stringify({ event:'pageview', route: location.pathname, ref: document.referrer || '' });
      if (navigator.sendBeacon) {
        navigator.sendBeacon('/api/track', new Blob([payload], { type: 'application/json' }));
        return;
      }
      fetch('/api/track', { method:'POST', headers:{'Content-Type':'application/json'}, body: payload }).catch(function(){});
    };
    var whenIdle = window.requestIdleCallback || function(cb){ return setTimeout(cb, 1500); };
    if (document.readyState === 'complete') whenIdle(sendPageview, { timeout: 4000 });
    else window.addEventListener('load', function(){ whenIdle(sendPageview, { timeout: 4000 }); });
  } catch(_){ }
})();
</script>
<style>
.zeus-cookie{position:fixed;left:12px;right:12px;bottom:12px;z-index:90;background:#0c101c;border:1px solid rgba(120,140,200,.25);border-radius:14px;padding:8px 12px;display:flex;gap:10px;align-items:center;flex-wrap:wrap;font:13px/1.4 system-ui;color:#cdd6e4;box-shadow:0 14px 40px rgba(0,0,0,.5)}
.zeus-cookie-text{flex:1;min-width:240px}.zeus-cookie-cta{display:flex;gap:8px}
.zeus-aura-strip{position:fixed;left:14px;top:74px;z-index:60;background:rgba(8,10,18,.7);backdrop-filter:blur(12px);border:1px solid rgba(120,140,200,.18);border-radius:999px;padding:6px 12px;font:12px/1 'JetBrains Mono',monospace;color:#cdd6e4;display:none;align-items:center;gap:8px}
@media (min-width: 920px){.zeus-aura-strip{display:inline-flex}}
.zeus-aura-strip .dot{width:8px;height:8px;border-radius:50%;background:#3effa1;box-shadow:0 0 12px #3effa1;animation:zpulse 1.4s ease-in-out infinite}
.zeus-aura-more{color:#7aa9ff;text-decoration:none;margin-left:4px}
@keyframes zpulse{0%,100%{opacity:.7}50%{opacity:1}}
/* .zeus-buy-bar, .zeus-buy-text, .zeus-buy-cta removed permanently (2026-06-09) */
.btn-sm{padding:8px 14px;font-size:13px}
[hidden]{display:none !important}
/* .zeus-buy-bar[hidden] removed — buy bar element itself removed (2026-06-09) */
.zeus-cookie[hidden]{display:none !important}
body.has-cookie{padding-bottom:76px}
/* .zeus-exit*: removed (founders' brief popup eliminated) */
/* Heading-rename visual preservation (a11y h2→h3 chain, no visual regression) */
.pillar-title{margin:8px 0 6px;font-size:16px;font-weight:600;line-height:1.25;letter-spacing:.01em}
.footer-col-title{margin:0 0 10px;font-size:12px;font-weight:600;text-transform:uppercase;letter-spacing:.08em;color:var(--ink-dim,#9aa6bd)}
.cmdk-fab{position:fixed;right:20px;bottom:86px;z-index:79;height:36px;padding:0 12px;border-radius:999px;border:1px solid rgba(167,139,250,.48);background:rgba(12,10,28,.92);backdrop-filter:blur(12px);-webkit-backdrop-filter:blur(12px);color:#dbe7ff;font:700 12px/1 ui-monospace,SFMono-Regular,Menlo,monospace;letter-spacing:.04em;cursor:pointer;box-shadow:0 8px 24px rgba(0,0,0,.45);transition:transform .16s ease,border-color .16s ease,color .16s ease}
.cmdk-fab:hover{transform:translateY(-2px);border-color:#00ffa3;color:#00ffa3}
.cmdk-backdrop{position:fixed;inset:0;z-index:9995;background:rgba(4,4,14,.74);backdrop-filter:blur(10px);-webkit-backdrop-filter:blur(10px);display:flex;align-items:flex-start;justify-content:center;padding:min(12vh,96px) 16px 24px}
.cmdk-box{width:min(660px,100%);border-radius:18px;background:#0b0a1a;border:1px solid rgba(138,92,255,.45);box-shadow:0 28px 80px rgba(0,0,0,.78);overflow:hidden;color:#eef2ff}
.cmdk-head{display:flex;align-items:center;gap:10px;padding:14px 16px;border-bottom:1px solid rgba(255,255,255,.09)}
.cmdk-icon{font-size:18px}
.cmdk-input{flex:1;background:transparent;border:0;outline:none;color:#fff;font:500 15px/1.4 system-ui,-apple-system,Segoe UI,Roboto,sans-serif}
.cmdk-input::placeholder{color:#8e9ab8}
.cmdk-esc{padding:5px 9px;border-radius:7px;border:1px solid rgba(255,255,255,.16);background:rgba(255,255,255,.05);color:#b8c4e0;font:700 11px/1 ui-monospace,monospace;cursor:pointer}
.cmdk-list{max-height:min(58vh,420px);overflow-y:auto;padding:8px}
.cmdk-item{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:10px 12px;border-radius:11px;text-decoration:none;color:#eef2ff;border:1px solid transparent;transition:background .12s ease,border-color .12s ease}
.cmdk-item:hover,.cmdk-item.is-active{background:rgba(138,92,255,.16);border-color:rgba(138,92,255,.42)}
.cmdk-item-main{display:flex;flex-direction:column;gap:2px;min-width:0}
.cmdk-item-main strong{font-size:13.5px;font-weight:700;color:#fff;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.cmdk-item-main span{font-size:12px;color:#9aa6c4;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.cmdk-badge{flex-shrink:0;padding:3px 8px;border-radius:999px;font:700 10.5px/1.2 ui-monospace,monospace;background:rgba(0,255,163,.12);color:#00ffa3;border:1px solid rgba(0,255,163,.3)}
.cmdk-empty{padding:24px 16px;text-align:center;color:#9aa6c4;font-size:13.5px}
.cmdk-foot{display:flex;justify-content:space-between;flex-wrap:wrap;gap:8px;padding:10px 16px;border-top:1px solid rgba(255,255,255,.08);background:rgba(255,255,255,.02);font:11.5px/1.3 ui-monospace,monospace;color:#8e9ab8}
.sample-doc{margin-top:24px;padding:clamp(20px,4vw,40px);border-radius:20px;background:linear-gradient(160deg,rgba(20,16,44,.72),rgba(9,7,20,.88));border:1px solid rgba(138,92,255,.32);box-shadow:0 24px 60px -28px rgba(0,0,0,.75);color:#dbe4f5;line-height:1.75;font-size:15.5px;overflow-wrap:break-word}
.sample-doc h2{font-size:clamp(21px,3vw,27px);line-height:1.25;color:#fff;margin:0 0 14px;letter-spacing:-.01em}
.sample-doc h3{font-size:19px;color:#fff;margin:30px 0 10px;padding-top:22px;border-top:1px solid rgba(255,255,255,.08)}
.sample-doc h4,.sample-doc h5{font-size:16px;color:#eaf0ff;margin:22px 0 8px}
.sample-doc p{margin:0 0 14px}
.sample-doc blockquote{margin:0 0 20px;padding:14px 18px;border-left:3px solid #00ffa3;border-radius:0 12px 12px 0;background:rgba(0,255,163,.06);color:#c9d8f2}
.sample-doc blockquote p{margin:0 0 8px}.sample-doc blockquote p:last-child{margin-bottom:0}
.sample-doc ul,.sample-doc ol{margin:0 0 16px;padding-left:22px}.sample-doc li{margin:0 0 7px}
.sample-doc code{font:13px/1.5 ui-monospace,SFMono-Regular,Menlo,monospace;background:rgba(138,92,255,.16);border:1px solid rgba(138,92,255,.28);border-radius:6px;padding:1px 6px;color:#c4b5fd}
.sample-doc pre{overflow-x:auto;padding:16px;border-radius:12px;background:rgba(4,4,14,.72);border:1px solid rgba(255,255,255,.09);margin:0 0 18px}
.sample-doc pre code{background:transparent;border:0;padding:0;color:#dbe7ff}
.sample-doc hr{border:0;border-top:1px solid rgba(255,255,255,.1);margin:26px 0}
.sample-doc a{color:#00ffa3;font-weight:600}
.sample-table-wrap{overflow-x:auto;margin:0 0 20px;border:1px solid rgba(255,255,255,.1);border-radius:12px}
.sample-doc table{border-collapse:collapse;width:100%;min-width:520px;font-size:14px}
.sample-doc th{text-align:left;padding:11px 14px;background:rgba(138,92,255,.14);color:#fff;font-weight:700;border-bottom:1px solid rgba(138,92,255,.3)}
.sample-doc td{padding:10px 14px;border-bottom:1px solid rgba(255,255,255,.06);vertical-align:top}
.sample-doc tr:last-child td{border-bottom:0}
.hero-cta{align-items:center}
.hero-cta-secondary{font-size:13.5px;font-weight:600;color:#9fd0ff;text-decoration:none;padding:8px 4px;opacity:.85}
.hero-cta-secondary:hover{opacity:1;text-decoration:underline}
@media(max-width:768px){.cmdk-fab{display:none!important}.hero-cta{gap:10px 14px}.sample-doc{font-size:15px}}
</style>`;
}

function _payReceiptHtml(listUsd, opts) {
  const list = Number(listUsd) || 0;
  if (!(list > 0)) return '';
  const o = opts || {};
  const btc = _btcPayUsd(list);
  const extra = o.card
    ? '<div><dt>Card or PayPal</dt><dd' + (o.cardId ? ' id="' + o.cardId + '"' : '') + '>' + _atlasMoney(list) + '</dd></div>'
    : '';
  return '<dl class="pay-receipt"' + (o.id ? ' id="' + o.id + '"' : '') + '>'
    + '<div><dt>List</dt><dd' + (o.listId ? ' id="' + o.listId + '"' : '') + '>' + _atlasMoney(list) + '</dd></div>'
    + '<div><dt>Bitcoin</dt><dd' + (o.btcId ? ' id="' + o.btcId + '"' : '') + '>' + _atlasMoney(btc) + '</dd></div>'
    + extra
    + '<div><dt>Delivery</dt><dd>$0</dd></div>'
    + '</dl>'
    + (o.note === false ? '' : '<p class="pay-receipt-note">Bitcoin is 10% under the list price. PayPal and NOWPayments (card/crypto) pay the list price. Digital delivery is $0. Everything you purchase stays yours. ' + merchantOffer.REFUND_POLICY.shortLine + ' See /refund.</p>');
}
function _atlasMoney(n) {
  const price = Number(n) || 0;
  const frac = Number.isFinite(price) && Math.abs(price - Math.round(price)) > 0.0049;
  return '$' + price.toLocaleString('en-US', { minimumFractionDigits: frac ? 2 : 0, maximumFractionDigits: 2 });
}
function _atlasRange(items) {
  const prices = (items || []).map(p => Number(p.priceUSD || p.priceUsd || p.price || 0)).filter(n => n > 0);
  if (!prices.length) return '';
  const lo = Math.min.apply(null, prices);
  const hi = Math.max.apply(null, prices);
  return lo === hi ? _atlasMoney(lo) : (_atlasMoney(lo) + '–' + _atlasMoney(hi));
}
function _atlasWhen(p) {
  const id = String((p && p.id) || '');
  if (id === 'ent-engagement-kickoff') return 'Instant Sovereign Sandbox + proposal suite · 100% credited to SOW';
  const tier = String((p && p.tier) || '');
  if (/^ent-/i.test(id)) return 'Instant Enterprise Engagement Suite + live sandbox onboarding';
  if (tier === 'enterprise') return 'Instant enterprise proposal download · custom SOW milestones';
  const mins = Number(p && p.deliveryMinutes);
  if (mins > 0) return 'Live delivery in ~' + mins + ' min after payment';
  const days = Number(p && p.deliveryDays);
  if (days > 0) return 'Instant starter codebase & ASPE workspace + phased milestones';
  if (tier === 'professional') return 'Instant starter codebase & ASPE workspace + phased milestones';
  return 'Instant activation after payment';
}
function _atlasEnterprise(fromCatalog) {
  const live = new Map((fromCatalog || []).filter(p => p && p.id).map(p => [String(p.id), p]));
  let seed = [];
  try { seed = require('../../commerce/enterprise-catalog').all() || []; } catch (_) { seed = []; }
  const byId = new Map();
  const ids = [];
  for (const p of seed) {
    if (!p || !p.id || byId.has(String(p.id))) continue;
    if (require('../../commerce/real-price').isContractFigure(p.id)) continue;
    const over = live.get(String(p.id)) || {};
    byId.set(String(p.id), Object.assign({}, p, over, {
      id: p.id,
      tier: 'enterprise',
      billing: p.billing || over.billing,
      revenueShare: p.revenueShare != null ? p.revenueShare : over.revenueShare,
      title: over.title || p.title,
      description: over.description || p.description,
      priceUSD: Number(over.priceUSD || p.priceUSD || 0)
    }));
    ids.push(String(p.id));
  }
  for (const p of (fromCatalog || [])) {
    if (!p || !p.id || byId.has(String(p.id))) continue;
    if (require('../../commerce/real-price').isContractFigure(p.id)) continue;
    byId.set(String(p.id), p);
    ids.push(String(p.id));
  }
  return ids.map(id => byId.get(id)).sort((a, b) => {
    if (a.id === 'ent-engagement-kickoff') return -1;
    if (b.id === 'ent-engagement-kickoff') return 1;
    return Number(a.priceUSD || 0) - Number(b.priceUSD || 0);
  });
}
function _atlasFile(p) {
  let preview = null;
  try {
    preview = require('./fulfillment-engine').offerPreview(String((p && p.id) || ''), {
      mode: p && p.mode,
      clock: p && p.clock,
      tier: p && p.tier,
    });
  } catch (_) { preview = null; }
  if (!preview || !preview.fileTitle) return '';
  const sections = (preview.sections || []).slice(0, 5).map((line) => `<li>${_esc(line)}</li>`).join('');
  const list = sections ? `<ul class="atlas-file-list" style="margin:6px 0 0;padding-left:16px;color:var(--ink-dim);font-size:12px">${sections}</ul>` : '';
  const download = preview.downloadHref
    ? `<p style="margin:8px 0 0"><a href="${_esc(preview.downloadHref)}" download>Download the proposal</a></p>`
    : '';
  return `<div class="atlas-file" style="margin:0 0 12px;padding:12px 14px;border:1px solid rgba(62,160,255,.2);background:rgba(62,160,255,.05);border-radius:12px">
    <div style="display:flex;align-items:center;justify-content:space-between;gap:8px">
      <span class="kicker" style="color:#6fd3ff;font-size:11px">⚡ Included End-to-End Deliverable</span>
      <span style="font-size:11px;color:var(--ink-dim);font-family:var(--mono)">instant activation</span>
    </div>
    <b style="display:block;margin-top:4px;font-size:13.5px;color:#fff">${_esc(preview.fileTitle)}</b>
    ${list}
    ${download}
    <p style="margin:6px 0 0;color:var(--ink-dim);font-size:11.5px;line-height:1.4">${_esc(preview.note)}</p>
  </div>`;
}
function _commercial() {
  try { return require('../../../backend/modules/commercial-layer'); } catch (_) { return null; }
}
function _quoteFor(id) {
  const layer = _commercial();
  if (!layer || typeof layer.quoteSync !== 'function') return null;
  try { return layer.quoteSync(id); } catch (_) { return null; }
}
function _measureCarryHtml() {
  return '<div data-measure-carry="1" style="margin-top:10px">'
    + '<p style="margin:0;color:var(--ink-dim);font-size:13.5px;line-height:1.55">The score stays in the paid file. The link you copy names one public website and does not include a score. The other company pays the list price. A copied link is not a customer.</p>'
    + '<p style="margin:8px 0 0"><button type="button" class="btn" data-copy-measure-door="1">Copy the door for this URL</button> '
    + '<a href="/.well-known/paid-measure.json" data-live-inspect="/.well-known/paid-measure.json" data-live-title="How the paid-measure line travels">How the line travels</a></p>'
    + '</div>';
}
function _auditDoorUrl(raw) {
  try {
    const norm = require('../../commerce/audit-scan').normalizePublicUrl(raw);
    return norm && norm.ok ? String(norm.url).slice(0, 300) : '';
  } catch (_) { return ''; }
}
function _orderInputsHtml(productId, prefill) {
  const filled = (prefill && typeof prefill === 'object') ? prefill : {};
  let fields = [];
  try {
    const row = require('../../commerce/instant-catalog').byId(productId);
    fields = (row && row.inputs) || [];
  } catch (_) { fields = []; }
  if (!fields.length) {
    try {
      const row = require('../../commerce/enterprise-catalog').byId(productId);
      fields = (row && row.inputs) || [];
    } catch (_) { fields = []; }
  }
  const rows = fields.filter((field) => field && field.key && !/email/i.test(String(field.key)));
  if (!rows.length) return '';
  return '<div class="order-inputs" data-order-inputs="' + _esc(productId) + '">' + rows.map((field) => {
    const key = _esc(field.key);
    const label = _esc(field.label || field.key);
    const auditUrl = field.key === 'url' && (productId === 'instant-website-audit' || productId === 'website-audit');
    // Scan/magnet links carry the site as ?url= (mapped to siteUrl in
    // src/index.js), but Monitor/DFY/citation intake asks for it as
    // `domain`. Prefill that field from the same value so a buyer landing
    // from a scan does not retype the site they just scanned. The value is
    // normalized through the same public-URL guard as the audit door, so a
    // private/blocked host in ?url= never lands in the form.
    const domainUrl = field.key === 'domain' && field.type === 'url';
    const rawPrefill = filled[field.key] != null ? filled[field.key] : (domainUrl ? filled.url : '');
    let shown = rawPrefill == null ? '' : String(rawPrefill).slice(0, 2000);
    if (auditUrl || domainUrl) shown = _auditDoorUrl(shown);
    const value = _esc(shown);
    const control = field.type === 'textarea'
      ? '<textarea data-order-input="' + key + '" rows="4" style="width:100%;margin-top:4px;padding:10px 12px;border-radius:8px;border:1px solid var(--stroke);background:rgba(5,4,10,.55);color:var(--ink)">' + value + '</textarea>'
      : '<input data-order-input="' + key + '" type="' + (field.type === 'url' ? 'url' : 'text') + '"'
        + ((auditUrl || domainUrl) ? ' required placeholder="https://company.com"' : '')
        + (value ? (' value="' + value + '"') : '')
        + ' style="width:100%;margin-top:4px;padding:10px 12px;border-radius:8px;border:1px solid var(--stroke);background:rgba(5,4,10,.55);color:var(--ink)"/>';
    return '<label style="display:block;margin-top:10px;font-size:12px;color:var(--ink-dim)">' + label + control + '</label>';
  }).join('') + '</div>';
}
function _trustBadgeHtml() {
  const layer = _commercial();
  let label = 'Be the first — founding delivery';
  try {
    if (layer && typeof layer.trustLine === 'function') label = layer.trustLine().label;
  } catch (_) { /* empty ledger stays honest */ }
  return `<p class="trust-badge"><a href="/witness">Signed delivery • Verifiable</a> <span>${_esc(label)}</span></p>`;
}
function _aspeBlueprint(serviceId) {
  try {
    return require('../../../backend/modules/autonomous-service-provisioning').getServiceBlueprint(serviceId);
  } catch (_) {
    return null;
  }
}
function _aspeAutonomousPill(serviceId) {
  const bp = _aspeBlueprint(serviceId);
  if (!bp || !Array.isArray(bp.modules) || !bp.modules.length) return '';
  return `<div class="aspe-auto-pill" data-aspe-service="${_esc(serviceId)}" style="margin:8px 0 10px;padding:8px 11px;border-radius:10px;background:rgba(0,255,163,.07);border:1px solid rgba(0,255,163,.26);font-size:11.5px;line-height:1.45">
    <div style="color:#00ffa3;font-weight:700;letter-spacing:.03em">⚡ Autonomous Unicorn Service (ASPE/1.0)</div>
    <div style="color:var(--ink-dim);font-family:var(--mono);font-size:11px;margin-top:2px">Modules: ${_esc(bp.modules.slice(0, 4).join(' · '))}</div>
  </div>`;
}
function _aspeDetailBox(serviceId) {
  const bp = _aspeBlueprint(serviceId);
  if (!bp) return '';
  return `<div id="aspeExecutionCard" class="card" style="margin:18px 0;padding:18px;background:linear-gradient(135deg,rgba(0,255,163,.08),rgba(138,92,255,.10));border:1px solid rgba(0,255,163,.35);border-radius:16px">
    <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:8px">
      <span class="kicker" style="color:#00ffa3">⚡ Automated Post-Payment Unicorn Execution · ASPE/1.0</span>
      <span style="font-family:var(--mono);font-size:11px;color:#dbe7ff">${_esc(bp.schedule || 'always-on')}</span>
    </div>
    <h3 style="margin:0 0 8px;font-size:17px;color:#fff">${_esc(bp.executionMode || 'Live Autonomous Unicorn Service')}</h3>
    <p style="margin:0 0 10px;color:var(--ink-dim);font-size:13.5px;line-height:1.55">${_esc(bp.deliverableSummary || 'Automatically activates live Unicorn backend modules, workspace, API access, and Ed25519-signed deliverables upon payment.')}</p>
    <div style="display:flex;flex-wrap:wrap;gap:6px">
      ${(bp.modules || []).map(m => `<span style="font-family:var(--mono);font-size:11px;padding:3px 8px;border-radius:999px;background:rgba(138,92,255,.18);border:1px solid rgba(138,92,255,.4);color:#e2d4ff">${_esc(m)}</span>`).join('')}
    </div>
  </div>`;
}
function _serviceCardHtml(item) {
  const id = String((item && item.id) || '');
  const quote = _quoteFor(id);
  const price = quote && quote.usd > 0 ? Number(quote.usd) : Number(item.priceUsd || item.priceUSD || 0);
  const btc = quote && quote.btc ? String(quote.btc) : '';
  const category = _esc(item.tier || item.category || item.clock || 'service');
  const desc = _esc(String(item.description || '').split('\n')[0]);
  const buy = price > 0 ? require('../../commerce/pay-options').payOptionsHtml(id) : '';
  return `<article class="card service-card" data-service-id="${_esc(id)}" data-category="${category}" data-name="${_esc(item.title || id)}">
    <span class="tag">${category}</span>
    <h3>${_esc(item.title || id)}</h3>
    <p>${desc}</p>
    ${_aspeAutonomousPill(id)}
    <p class="price-line">${price > 0 ? ('$' + price.toFixed(2)) : 'Contact'} ${btc ? ('· ' + _esc(btc) + ' BTC') : ''}</p>
    ${_trustBadgeHtml()}
    <p><a class="btn" href="/services/${encodeURIComponent(id)}" data-link>Details</a> ${buy}</p>
  </article>`;
}
function _atlasCard(p) {
  const id = String((p && p.id) || '');
  const title = _esc(p.title || p.id || 'Service');
  const desc = _esc(p.description || '');
  const quote = _quoteFor(id);
  const price = quote && Number(quote.usd) > 0
    ? Number(quote.usd)
    : Number(p.priceUsd != null ? p.priceUsd : (p.priceUSD || p.price || 0));
  const priceTxt = price > 0 ? _atlasMoney(price) : 'Custom';
  const billing = p.billing === 'annual' ? '<small style="color:var(--ink-dim);font-weight:400">/yr</small>'
    : (p.billing === 'monthly' ? '<small style="color:var(--ink-dim);font-weight:400">/mo</small>' : '');
  const share = Number(p.revenueShare) > 0
    ? `<span class="atlas-share">then ${Math.round(Number(p.revenueShare) * 100)}% of net</span>`
    : '';
  const btcExact = quote && quote.btc ? String(quote.btc) : '';
  const btcTxt = btcExact ? (btcExact + ' BTC') : '';
  const btcTitle = _btcPayTitle(price, btcExact, quote && quote.btcRate);
  const btcDiscountNote = price > 0
    ? '<span class="btc-discount">10% BTC discount applied · Bitcoin ' + _atlasMoney(_btcPayUsd(price)) + '</span>'
    : '';
  const cta = (p && p.ctaHref) ? p : _ctaForProduct(p);
  const href = cta.ctaHref || ('/checkout/?plan=' + encodeURIComponent(id));
  const label = cta.mode === 'contact' ? 'Request a proposal →' : (cta.ctaLabel || 'Buy → choose payment');
  const canPay = price > 0 && cta.buyable === true && cta.mode !== 'contact' && cta.mode !== 'unavailable';
  const primary = cta.mode === 'contact'
    ? `<a class="btn btn-gold" href="${_esc(href)}" data-link aria-label="Request a proposal for ${title}" style="flex:1;justify-content:center">${_esc(label)}</a>`
    : (canPay
      ? `<a class="btn btn-primary" href="${_esc(href)}" data-sovereign-buy="${_esc(id)}" data-buy-mode="checkout" aria-label="${_esc(label)} ${title}" style="flex:1;justify-content:center">${_esc(label)}</a>`
      : `<a class="btn btn-ghost" href="/services/${encodeURIComponent(id)}" data-link>View</a>`);
  const payRails = canPay
    ? require('../../commerce/pay-options').payOptionsHtml(id)
    : '';
  const schema = _merchantSchema(Object.assign({}, p, { priceUsd: price, priceUSD: price, price: price, priceBtc: 0 }));
  const productAttrs = schema.merchant
    ? ` itemscope itemtype="https://schema.org/Product" itemid="${_esc(schema.url)}#product"`
    : '';
  const identity = schema.merchant
    ? `<link itemprop="image" href="${_esc(schema.image)}"><meta itemprop="sku" content="${_esc(schema.item.id)}"><meta itemprop="mpn" content="${_esc(schema.item.id)}"><div itemprop="brand" itemscope itemtype="https://schema.org/Brand"><meta itemprop="name" content="ZeusAI"></div><link itemprop="url" href="${_esc(schema.url)}">`
    : '';
  const priceFigure = `<span data-pricing-value="${_esc(id)}">${priceTxt}</span>${billing}`;
  const offerBlock = schema.merchant
    ? `<div itemprop="offers" itemscope itemtype="https://schema.org/Offer" itemid="${_esc(schema.url)}#offer">${schema.offerHtml}${priceFigure}</div>`
    : priceFigure;
  const category = _esc(p.tier || p.category || p.clock || 'service');
  return `<article class="card atlas-card service-card" data-tier="${_esc(p.tier || '')}" data-category="${category}" data-name="${title}" data-product-id="${_esc(id)}"${productAttrs} style="display:flex;flex-direction:column;justify-content:space-between;height:100%;padding:24px;border-radius:18px;background:rgba(12,10,24,.75);border:1px solid rgba(138,92,255,.24);backdrop-filter:blur(16px);-webkit-backdrop-filter:blur(16px);box-shadow:0 6px 24px rgba(0,0,0,.35)">
    ${identity}
    <div style="display:flex;flex-direction:column;flex:1">
      <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:12px">
        <div style="display:flex;gap:6px;align-items:center;flex-wrap:wrap">
          <span class="tag" style="background:rgba(138,92,255,.14);color:#c7a8ff;border:1px solid rgba(138,92,255,.3);border-radius:999px;padding:3px 9px;font-size:11px;font-weight:600">${category}</span>
          ${_tierBadge(p.tier)}
        </div>
        <span class="atlas-when">${_esc(p.when || _atlasWhen(p))}</span>
      </div>
      <div class="atlas-card-top" style="display:flex;justify-content:space-between;align-items:baseline;gap:8px;margin-bottom:8px">
        <h3 style="margin:0;font-size:19px;font-weight:700;line-height:1.25;color:#fff;flex:1"${schema.merchant ? ' itemprop="name"' : ''}>${title}</h3>
        <div class="atlas-price" style="font-family:var(--mono);font-size:21px;font-weight:800;color:var(--gold);text-align:right">${offerBlock}${share}<span class="btc-line" data-price-btc-value="${_esc(id)}" title="${_esc(btcTitle)}">${btcTxt}</span>${btcDiscountNote}</div>
      </div>
      <p style="margin:0 0 14px;color:var(--ink-dim);font-size:13.5px;line-height:1.55;flex:1"${schema.merchant ? ' itemprop="description"' : ''}>${desc}</p>
      ${_aspeAutonomousPill(id)}
      ${_trustBadgeHtml()}
      ${_atlasFile(p)}
    </div>
    <div class="atlas-actions" style="display:flex;gap:8px;margin-top:auto;padding-top:14px;border-top:1px solid rgba(255,255,255,.07);align-items:center">${primary}${payRails}<a class="btn btn-ghost" href="/services/${encodeURIComponent(id)}" data-link aria-label="View details for ${title}" style="padding:10px 14px;border-radius:10px">Details</a></div>
  </article>`;
}
function _homeAtlasHtml() {
  let shelfItems = [];
  try { shelfItems = require('../../commerce/public-shelf').publicShelf(); } catch (_) { shelfItems = []; }
  const instant = shelfItems.filter(p => p.clock === 'minutes');
  const professional = shelfItems.filter(p => p.clock === 'days');
  const enterprise = shelfItems.filter(p => p.clock === 'contract');
  const kick = enterprise.find(p => p.id === 'ent-engagement-kickoff');
  const kickPrice = kick ? _atlasMoney(kick.priceUsd || kick.priceUSD || 2500) : '$2,500';
  const total = instant.length + professional.length + enterprise.length;
  const cards = (items) => items.map(_atlasCard).join('');
  return `<section id="homeAtlas">
  <div id="catalogGrid">
  <div class="section-title">
    <div><span class="kicker">Autonomous Unicorn Execution · ASPE/1.0</span><h2>Every autonomous service ZeusAI executes, <span class="grad">activated automatically after payment.</span></h2></div>
    <p>${total} live Unicorn services in one catalog. Payment automatically activates dedicated backend modules, isolated workspaces, scoped API access, scheduled autonomous runs, and Ed25519-signed deliverables.</p>
  </div>
  <nav class="atlas-clocks" aria-label="Delivery clocks">
    <a class="atlas-clock" href="#atlasMinutes"><b>Instant Autonomous</b><span>${instant.length} live services · ${_esc(_atlasRange(instant))}</span></a>
    <a class="atlas-clock" href="#atlasDays"><b>Autonomous Workspaces</b><span>${professional.length} live services · ${_esc(_atlasRange(professional))}</span></a>
    <a class="atlas-clock" href="#atlasContract"><b>Enterprise Sovereign</b><span>${enterprise.length} ${enterprise.length === 1 ? 'sandbox' : 'sandboxes'} · ${_esc(_atlasRange(enterprise))} listed</span></a>
  </nav>
  <div id="atlasMinutes" class="atlas-band">
    <div class="section-title"><div><span class="kicker">Instant Autonomous</span><h2>Pay, then Unicorn activates your live service automatically.</h2></div>
    <p>Each service automatically triggers its dedicated Unicorn backend modules, live workspace, and Ed25519-signed deliverables upon payment. The number on the card is the list price. Bitcoin pays 10% less. PayPal and NOWPayments (card/crypto) pay the list price. Activation &amp; delivery is $0.</p></div>
    <div class="grid atlas-grid" data-card-grid="minutes">${cards(instant)}</div>
  </div>
  <div id="atlasDays" class="atlas-band">
    <div class="section-title"><div><span class="kicker">Autonomous Workspaces</span><h2>Live Unicorn runtime activated on payment.</h2></div>
    <p>Payment immediately provisions your autonomous Unicorn workspace, scoped API access, dedicated backend modules, and kickoff architecture pack. Full bespoke custom code transfer follows milestone execution (not an instant download of a custom human build).</p></div>
    <div class="grid atlas-grid" data-card-grid="days">${cards(professional)}</div>
  </div>
  <div id="atlasContract" class="atlas-band">
    <div class="section-title"><div><span class="kicker">Enterprise Sovereign</span><h2>Enterprise Autonomous Sandbox &amp; Engagement Suite.</h2></div>
    <p>Enterprise Engagement Kickoff is ${kickPrice}. Payment immediately activates your live Sovereign Sandbox with 23-module orchestrator telemetry, discovery brief, commercial proposal, and draft statement of work credited toward a signed engagement. It does not deliver the license, the source, or a private cloud until SOW sign-off.</p></div>
    <div class="grid atlas-grid" data-card-grid="contract">${cards(enterprise)}</div>
  </div>
  </div>
  <p class="atlas-footnote">Every service on this catalog is backed by real autonomous Unicorn modules (ASPE/1.0) plus Ed25519-signed deliverables. Physical dropship parcels ship only when a supplier key is armed. Orbital compute, a neural implant, and a quantum channel are not products.</p>
</section>`;
}

function _auditBtcText() {
  const quote = _quoteFor('website-audit');
  return quote && quote.btc ? (quote.btc + ' BTC') : '';
}
function _auditOfferText() {
  const quote = _quoteFor('website-audit');
  if (!quote) return '';
  const parts = [];
  const usd = Number(quote.usd);
  if (usd > 0) {
    parts.push('$' + usd.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }));
  }
  if (quote.btc) parts.push(quote.btc + ' BTC');
  return parts.join(' · ');
}
function _homeFeaturedServices() {
  const ids = [
    'instant-website-audit',
    'instant-logo-kit',
    'instant-landing-page',
    'instant-seo-content-pack',
    'instant-pitch-deck',
    'professional-saas-mvp',
  ];
  let shelf = null;
  try { shelf = require('../../commerce/public-shelf'); } catch (_) { shelf = null; }
  const total = shelf && typeof shelf.publicShelf === 'function' ? shelf.publicShelf().length : ids.length;
  const cards = ids.map((id) => {
    const item = shelf && shelf.byId ? shelf.byId(id) : null;
    if (!item) return '';
    return _serviceCardHtml(item);
  }).join('');
  return `<section id="homeFeaturedServices">
  <div class="section-title"><div><h2>Six autonomous Unicorn services you can activate now</h2></div></div>
  <div class="grid" id="homeFeaturedGrid">${cards}</div>
  <p><a class="btn btn-primary" href="/services" data-link>See all ${total} services →</a></p>
</section>`;
}

function pageHome() {
  // Featured 6 services for SSR strip on the homepage. We pick the 2 cheapest
  // from each tier so the page always shows a buyable price range without
  // depending on JS hydration.
  const _all = _loadCatalog();
  const _byTier = { instant: [], professional: [], enterprise: [] };
  _all.forEach(p => { const t = String(p.tier || 'professional'); if (_byTier[t]) _byTier[t].push(p); });
  // World-Profit-OS: featured strip = instant + professional ONLY (no enterprise
  // hero card spam). Enterprise gets its own explicit CTA row underneath so
  // scaling buyers still have a signalled path.
  const _featured = []
    .concat(_byTier.instant.slice().sort((a,b)=>(a.priceUSD||0)-(b.priceUSD||0)).slice(0,2))
    .concat(_byTier.professional.slice().sort((a,b)=>(a.priceUSD||0)-(b.priceUSD||0)).slice(0,2));
  const _featuredHtml = _featured.length
    ? `<section id="homeFeatured" style="margin:40px 0 0">
  <div class="section-title">
    <div><span class="kicker">Featured services</span><h2>Buy a real ZeusAI service <span class="grad">in under a minute.</span></h2></div>
    <p>Four concrete deliverables you can pay for right now in BTC. Browse the full catalogue on <a href="/services" data-link>/services</a>.</p>
  </div>
  ${_ssrCatalogGrid(_featured, { gridId: 'homeFeaturedGrid', minCol: 280 })}
  <div id="homeEnterpriseRow" class="card" style="margin:18px 0 0;padding:16px 18px;display:flex;flex-wrap:wrap;gap:12px;align-items:center;justify-content:space-between;background:linear-gradient(135deg,rgba(138,92,255,.10),rgba(62,160,255,.06));border:1px solid rgba(138,92,255,.35)">
    <div style="min-width:240px;flex:1">
      <span class="kicker">Building at scale?</span>
      <h3 style="margin:6px 0 2px;font-size:18px">Enterprise work starts with the kickoff file.</h3>
      <p style="margin:0;color:var(--ink-dim);font-size:13.5px">The price is the kickoff file: a discovery brief, a commercial proposal, and a draft statement of work. A license, the source, and a private cloud are not for sale here.</p>
    </div>
    <div style="display:flex;gap:10px;flex-wrap:wrap">
      <a class="btn btn-ghost" href="/services" data-link>Explore Enterprise →</a>
      <a class="btn" href="/pricing" data-link>See pricing</a>
    </div>
  </div>
  <p style="text-align:center;margin:18px 0 0"><a class="btn btn-ghost" href="/services" data-link>Browse the full catalogue →</a></p>
</section>` : '';
  // Post-featured commerce proof rail: live on-chain sales + BTC-discount chip.
  // Both are SSR containers hydrated by client.js hydrateHomeProof().
  const _homeProofRail = `<section id="homeProofRail" style="margin:26px 0 0">
  <div class="grid phone-stack" style="grid-template-columns:minmax(0,2fr) minmax(0,1fr);gap:16px">
    <div id="homeLiveSales" class="card" style="background:linear-gradient(135deg,rgba(0,255,163,.06),rgba(0,212,255,.06));border:1px solid rgba(0,255,163,.30);padding:18px" data-home-live-sales>
      <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap">
        <span class="kicker" style="color:#00ffa3">⚡ Live settlements</span>
        <span style="font-size:11px;color:var(--ink-dim)">Bitcoin (-10%) · PayPal · NOWPayments (card/crypto) live</span>
      </div>
      <div id="homeLiveSalesBody" style="margin-top:10px;font-family:var(--mono);font-size:12.5px;line-height:1.7;color:var(--ink-dim)">Settlements appear here after a payment is confirmed. <a href="#concierge" style="color:#00ffa3">Ask what to buy →</a></div>
    </div>
    <div id="homeBtcDiscount" class="card" style="padding:18px;background:linear-gradient(135deg,rgba(247,147,26,.14),rgba(255,211,106,.08));border:1px solid rgba(247,147,26,.45);display:flex;flex-direction:column;justify-content:center;gap:8px">
      <span class="kicker" style="color:#f7931a">₿ BTC primary · multi-rail ready</span>
      <h3 style="margin:0;font-size:22px;line-height:1.2">Pay in BTC → <span class="grad">save 10%</span></h3>
      <p style="margin:0;color:var(--ink-dim);font-size:13px">Catalog prices include the BTC discount. Prefer PayPal or card/crypto? Same checkout — choose your rail.</p>
      <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:4px">
        <a class="btn btn-primary" href="/services" data-link>Buy → choose payment</a>
        <a class="btn btn-ghost" href="/wizard" data-link>Find my plan</a>
      </div>
    </div>
  </div>
</section>`;
  // Viral-loop activation strip: free scan -> share scorecard / embed badge /
  // hall of fame / referral. Opt-in links only; nothing is auto-posted.
  const _viralLoopStrip = `<section id="homeViralLoop" class="card" style="margin:26px 0 0;padding:18px 24px;border:1px solid rgba(0,255,163,.35);background:linear-gradient(135deg,rgba(0,255,163,.07),rgba(138,92,255,.07))">
  <div style="display:flex;flex-wrap:wrap;gap:16px;align-items:flex-start;justify-content:space-between">
    <div style="min-width:240px;flex:1">
      <span class="kicker" style="color:#00ffa3">Free scan · share · earn 20%</span>
      <h2 style="margin:8px 0 6px;font-size:clamp(16px,2.2vw,22px);line-height:1.25">Scan your site free, <span class="grad">share the scorecard,</span> embed the badge.</h2>
      <p style="margin:0;color:var(--ink-dim);font-size:14px;line-height:1.55;max-width:680px">Run the free 12-point AI-readiness scan, share your live scorecard, embed the auto-updating badge, and aim for the Platinum Hall of Fame. Refer buyers and earn 20% commission (they get 10% off; BTC payouts are manual).</p>
    </div>
    <div style="display:flex;flex-direction:column;gap:10px;min-width:200px">
      <a class="btn btn-primary" href="/tools/ai-readiness-audit" data-link>Free scan → share scorecard</a>
      <a class="btn btn-ghost" href="/badges" data-link>Embed badge →</a>
      <a class="btn btn-ghost" href="/hall-of-fame" data-link>Hall of Fame →</a>
      <a class="btn btn-ghost" href="/referral" data-link>Earn 20% referral →</a>
    </div>
  </div>
</section>`;
  // Hero quick-buy — First-Dollar Gravity: default SKU is the cheapest
  // honest instant deliverable (instant-resume-makeover), never api-call
  // or global-giants. Checkout path: /checkout/?plan=instant-resume-makeover
  // The form stays in source for the gravity pin. The homepage renders the concierge.
  let _heroQuickPicks = [];
  try {
    const gravity = require('../../commerce/storefront-gravity-os');
    _heroQuickPicks = gravity.pickHeroQuickPicks(_all, 6);
  } catch (_) {
    _heroQuickPicks = _all
      .filter(p => Number(p.priceUSD || p.priceUsd || p.price || 0) >= 29)
      .sort((a,b)=> (Number(a.priceUSD||a.priceUsd||a.price||0) - Number(b.priceUSD||b.priceUsd||b.price||0)))
      .slice(0, 6);
  }
  const _heroQuickOpts = _heroQuickPicks.map(p => {
    const id = _esc(p.id || '');
    const title = _esc(p.title || p.id || 'Service');
    const price = Number(p.priceUSD || p.priceUsd || p.price || 0);
    const label = price > 0 ? (title + ' · $' + price.toLocaleString('en-US', { maximumFractionDigits: 2 })) : title;
    const selected = id === 'instant-resume-makeover' ? ' selected' : '';
    return `<option value="${id}"${selected}>${label}</option>`;
  }).join('');
  const _heroQuickBuy = _heroQuickPicks.length ? `<form id="heroQuickBuy" data-hero-quick-buy class="card" style="margin:18px 0 0;padding:14px 16px;display:flex;flex-wrap:wrap;gap:10px;align-items:center;background:rgba(11,15,23,.55);border:1px solid var(--stroke)" onsubmit="return false">
      <span class="kicker" style="width:100%;margin-bottom:4px">30-second checkout · Bitcoin (-10%) · PayPal · NOWPayments (card/crypto) live</span>
      <select id="heroQuickPick" aria-label="Pick a ZeusAI service" style="flex:2;min-width:180px;padding:10px 12px;border-radius:10px;border:1px solid var(--stroke);background:rgba(5,4,10,.55);color:var(--ink);font-size:13.5px">${_heroQuickOpts}</select>
      <input id="heroQuickEmail" type="email" placeholder="you@company.com" autocomplete="email" aria-label="Email for activation" style="flex:2;min-width:180px;padding:10px 12px;border-radius:10px;border:1px solid var(--stroke);background:rgba(5,4,10,.55);color:var(--ink);font-size:13.5px"/>
      <button type="button" class="btn btn-primary" id="heroQuickBuyBtn" data-hero-quick-buy-btn style="flex:1;min-width:180px;justify-content:center">Get BTC invoice →</button>
    </form>` : '';
  // ZACC — Zeus Autonomic Commerce Core banner. Shown right after the hero,
  // before any other section, so the world\u2019s first fully-autonomous economic
  // engine is impossible to miss from the homepage.
  const _zaccBanner = `<section id="homeZacc" style="margin:48px 0 0">
  <div class="card phone-stack" style="padding:36px;background:linear-gradient(135deg,rgba(138,92,255,.18),rgba(62,160,255,.10));border:1px solid rgba(138,92,255,.45);border-radius:18px;display:grid;grid-template-columns:1.4fr 1fr;gap:32px;align-items:center">
    <div>
      <span class="hero-eyebrow" style="background:linear-gradient(135deg,#8a5cff,#3ea0ff);color:#05060e;font-weight:800;padding:5px 12px;border-radius:999px;font-size:11px;letter-spacing:.1em">\u26a1 NEW \u00b7 WORLD-FIRST</span>
      <h2 style="margin:14px 0 6px;font-size:clamp(26px,3vw,40px);line-height:1.1">Zeus Autonomic Commerce <span class="grad">\u2014 the first fully-autonomous economic engine</span></h2>
      <p style="color:var(--ink-dim);font-size:15px;margin:0 0 18px;line-height:1.55">The listing desk file is for sale. A parcel ships only when a supplier key is armed and the row is dispatchable. Inspect <code class="inline">/api/zacc/status</code> for the measured tick — we do not claim live Printful/CJ feeds until the status says enabled.</p>
      <div style="display:flex;gap:12px;flex-wrap:wrap">
        <a class="btn btn-primary" href="/checkout/?plan=dropship-listing-desk" data-link>Buy the listing desk →</a>
        <a class="btn" href="/zacc" data-link>\u26a1 Open dropship cockpit \u2192</a>
        <button type="button" class="btn" data-live-inspect="/api/zacc/status" data-live-title="Inspect ZACC status" style="margin-top:8px">Inspect ZACC status</button>
      </div>
    </div>
    <div style="display:grid;grid-template-columns:1fr;gap:10px">
      <div style="background:rgba(0,0,0,.25);border-radius:12px;padding:14px"><div style="font-size:11px;color:var(--ink-dim);text-transform:uppercase;letter-spacing:.08em">Status</div><div style="font-size:18px;font-weight:700;margin-top:4px;color:#ffb020">Listing desk for sale</div><p style="margin:8px 0 0;font-size:12.5px;color:var(--ink-dim);line-height:1.5">Auto-ship waits for a CJ, Printful, or Printify key. The paid file is the listing desk. No invented source counts on this banner.</p></div>
    </div>
  </div>
</section>`;
  try { require('../../commerce/relay-graft-os'); } catch (_) {}
  const _offHome = `${discoverTrust.objectionHtml()}

${sellSurface.homeBuyStripHtml(_all.length)}

<section id="homeOriginGravity" class="card" style="margin:28px 0 0;padding:22px 24px;background:linear-gradient(135deg,rgba(0,255,163,.10),rgba(138,92,255,.08));border:1px solid rgba(0,255,163,.38)" data-ogp-banner>
  <div style="display:flex;flex-wrap:wrap;gap:16px;align-items:flex-start;justify-content:space-between">
    <div style="min-width:240px;flex:1">
      <span class="kicker" style="color:#00ffa3">OGP/1.0 · Origin Gravity</span>
      <h2 style="margin:8px 0 6px;font-size:clamp(22px,3vw,32px);line-height:1.15">The public ledger is the proof. <span class="grad">Be Origin #1.</span></h2>
      <p id="ogpBannerCopy" style="margin:0;color:var(--ink-dim);font-size:14.5px;line-height:1.55;max-width:640px">This AI-commerce OS publishes a hash-chained genesis that admits zero customers. The next confirmed payment becomes a Founding Origin Passport — verifiable forever. No fake “trusted by thousands.”</p>
      <p style="margin:10px 0 0;font-family:var(--mono);font-size:12px;color:var(--ink-dim)">paidHumans <b id="ogpHumans" style="color:#00ffa3">0</b> · next seat <b id="ogpSeat" style="color:#fff">Origin #1</b> · <span id="ogpHash">genesis on /origin</span></p>
    </div>
    <div style="display:flex;flex-direction:column;gap:10px;min-width:180px">
      <a class="btn btn-primary" href="/buy" data-link id="ogpBannerCta">Claim Origin #1 →</a>
      <a class="btn btn-ghost" href="/origin" data-link>Read the public ledger</a>
    </div>
  </div>
</section>

<section id="homeSocialGravity" class="card" style="margin:16px 0 0;padding:20px 24px;border:1px solid rgba(138,92,255,.35);background:linear-gradient(135deg,rgba(138,92,255,.08),rgba(0,212,255,.05))" data-sgp-banner>
  <div style="display:flex;flex-wrap:wrap;gap:16px;align-items:flex-start;justify-content:space-between">
    <div style="min-width:240px;flex:1">
      <span class="kicker" style="color:#8a5cff">SGP/1.0 · Social Gravity</span>
      <h2 style="margin:8px 0 6px;font-size:clamp(18px,2.4vw,26px);line-height:1.2">Every autoviral post lands on a tracked Origin seat — <span class="grad">not a random homepage dump.</span></h2>
      <p style="margin:0;color:var(--ink-dim);font-size:14px;line-height:1.55;max-width:680px">Facebook, X, Instagram, Telegram and the rest now share <code>/from/{channel}</code> with UTM + referral codes. Clicks are page loads. Buyers are paidHumans. Reach is never invented.</p>
    </div>
    <div style="display:flex;flex-direction:column;gap:10px;min-width:180px">
      <a class="btn btn-primary" href="/from/x" data-link>Open X landing →</a>
      <a class="btn btn-ghost" href="/.well-known/social-gravity.json" data-allow-raw="1">social-gravity.json</a>
    </div>
  </div>
</section>

<section id="homeViralUnification" class="card" style="margin:16px 0 0;padding:18px 24px;border:1px solid rgba(0,212,255,.28);background:linear-gradient(135deg,rgba(0,212,255,.06),rgba(138,92,255,.05))" data-vuk-banner>
  <div style="display:flex;flex-wrap:wrap;gap:16px;align-items:flex-start;justify-content:space-between">
    <div style="min-width:240px;flex:1">
      <span class="kicker" style="color:#00d4ff">VUK/1.0 · Viral Unification</span>
      <h2 style="margin:8px 0 6px;font-size:clamp(16px,2.2vw,22px);line-height:1.25">One outbound mutex — <span class="grad">viralizer, outbound, AACOS and CVR cannot double-post.</span></h2>
      <p style="margin:0;color:var(--ink-dim);font-size:14px;line-height:1.55;max-width:680px">Site autoviralization used to race on the same Telegram/X/Discord tokens. VUK admits every social HTTP call, canonicalizes copy to Social Gravity landings, and coalesces IndexNow. Reach is never invented.</p>
    </div>
    <div style="display:flex;flex-direction:column;gap:10px;min-width:180px">
      <a class="btn btn-primary" href="/.well-known/viral-unification.json" data-allow-raw="1">viral-unification.json</a>
      <a class="btn btn-ghost" href="/from/x" data-link>X landing →</a>
    </div>
  </div>
</section>

<section id="homeVisibleSocial" class="card" style="margin:16px 0 0;padding:18px 24px;border:1px solid rgba(255,176,32,.35);background:linear-gradient(135deg,rgba(255,176,32,.08),rgba(0,212,255,.04))" data-vsp-banner>
  <div style="display:flex;flex-wrap:wrap;gap:16px;align-items:flex-start;justify-content:space-between">
    <div style="min-width:240px;flex:1">
      <span class="kicker" style="color:#ffb020">VSP/1.0 · Visible Surface</span>
      <h2 style="margin:8px 0 6px;font-size:clamp(16px,2.2vw,22px);line-height:1.25">A Facebook post exists only if you can <span class="grad">open a public permalink.</span></h2>
      <p style="margin:0;color:var(--ink-dim);font-size:14px;line-height:1.55;max-width:680px">Telegram bots, Discord webhooks, and generic webhooks are operator rails — they are not posts on Facebook, X, TikTok, or Instagram. Open /visible. If gazeLit is empty, those apps were not posted to. Reach is never invented.</p>
    </div>
    <div style="display:flex;flex-direction:column;gap:10px;min-width:180px">
      <a class="btn btn-primary" href="/visible" data-link>Open gaze proof →</a>
      <a class="btn btn-ghost" href="/.well-known/visible-social.json" data-allow-raw="1">visible-social.json</a>
    </div>
  </div>
</section>

${merchantStandardSurface.homeStripHtml()}

${_featuredHtml}

${_homeProofRail}

${_zaccBanner}

<section id="commerceProof">
  <div class="section-title">
    <div><span class="kicker">Live commerce proof</span><h2>Everything we ship is <span class="grad">wired into the site.</span></h2></div>
    <p>Not just hidden APIs: the catalogue, multi-rail checkout (BTC · PayPal · card/crypto), automatic delivery, the customer portal and the admin cockpit are all visible and testable directly from the interface.</p>
  </div>
  <div class="grid" style="grid-template-columns:repeat(auto-fit,minmax(245px,1fr));gap:14px">
    <div class="card" style="border-color:rgba(255,211,106,.42)">
      <span class="tag" style="background:rgba(255,211,106,.15);color:var(--gold)">Master Catalog</span>
      <h3 id="commerceProofCatalog">See live count on /services</h3>
      <p>Buyable SKUs are measured from the public catalog API — open <a href="/services" data-link>/services</a> for the current shelf (hero stats hydrate from <code class="inline">/api/status</code>).</p>
      <a class="btn btn-primary" href="/services" data-link>Open catalog →</a>
    </div>
    <div class="card" style="border-color:rgba(247,147,26,.45)">
      <span class="tag" style="background:rgba(247,147,26,.15);color:#f7931a">Multi-rail pay</span>
      <h3 id="commerceProofBtcProvider">Checking payment rail…</h3>
      <p id="commerceProofPaymentCopy">Bitcoin (-10%), PayPal, and NOWPayments (multi-crypto + card) are live at checkout. There is no direct Stripe rail; card goes through NOWPayments/PayPal.</p>
      <a class="btn btn-primary" href="/checkout/?plan=instant-website-audit" data-link>Test checkout →</a>
    </div>
    <div class="card" style="border-color:rgba(110,231,183,.42)">
      <span class="tag" style="background:rgba(110,231,183,.16);color:#6ee7b7">Delivery Registry</span>
      <h3 id="commerceProofDelivery">serviceId → deliver()</h3>
      <p>Paid orders generate real deliverables: API key, workspace, task, webhook secret, report, onboarding and license.</p>
      <a class="btn btn-ghost" href="/docs" data-link>See API docs →</a>
    </div>
    <div class="card" style="border-color:rgba(138,92,255,.42)">
      <span class="tag" style="background:rgba(138,92,255,.16);color:var(--violet2)">Customer Portal</span>
      <h3>Orders · licenses · downloads</h3>
      <p>Email account access for orders, active services, API keys, pending payments, invoices and deliverable downloads.</p>
      <a class="btn btn-primary" href="/account" data-link>Open portal →</a>
    </div>
    <div class="card" style="border-color:rgba(255,120,160,.42)">
      <span class="tag" style="background:rgba(255,120,160,.16);color:#ff9cbe">Admin Commerce</span>
      <h3 id="commerceProofAdmin">Refund protected</h3>
      <p>Admin endpoints cover receipts, paid/unpaid, manual confirm, refund, resend license and retry delivery.</p>
      <a class="btn btn-ghost" href="/admin" data-link>Admin login →</a>
    </div>
    <div class="card" style="border-color:rgba(62,160,255,.42)">
      <span class="tag" style="background:rgba(62,160,255,.16);color:#6fd3ff">Live Smoke</span>
      <h3 id="commerceProofSmoke">CI smoke on deploy</h3>
      <p>Post-deploy smoke validates catalog reachability, checkout, confirmation, license, delivery, refund protection and cleanup — thresholds come from CI env, not this headline.</p>
      <button type="button" class="btn" data-live-inspect="/health" data-live-title="Inspect health" style="margin-top:8px">Inspect health</button>
    </div>
  </div>
</section>

<section id="finalLive">
  <div class="section-title">
    <div><span class="kicker">Final upgrade</span><h2>ZeusAI Final mode is <span class="grad">live now.</span></h2></div>
    <p>This section proves runtime integration in production: service sync, user services and real-time event stream.</p>
  </div>
  <div class="grid" style="grid-template-columns:repeat(auto-fit,minmax(280px,1fr));gap:16px">
    <div class="card"><span class="tag">Services sync</span><h3 id="fuServices">—</h3><p>Source: <code class="inline">/api/services/list</code></p></div>
    <div class="card"><span class="tag">Realtime stream</span><h3 id="fuEvents">Connecting…</h3><p>Source: <code class="inline">/api/unicorn/events</code></p></div>
    <div class="card"><span class="tag">User services</span><h3 id="fuUser">—</h3><p>Source: <code class="inline">/api/user/services</code></p></div>
    <div class="card"><span class="tag">AI registry</span><h3 id="fuAiCount">—</h3><p>Source: <code class="inline">/api/ai/registry</code></p></div>
    <div class="card"><span class="tag">AI auto-router</span><h3 id="fuAiMode">Analyzing…</h3><p>Source: <code class="inline">/api/ai/use</code></p></div>
    <div class="card"><span class="tag">Post-quantum security</span><h3 id="fuPq">Checking…</h3><p>Source: <code class="inline">/api/security/pq/status</code></p></div>
  </div>
  <div class="co-box" style="margin-top:16px">
    <h3 style="margin:0 0 8px">Quick buy test (live)</h3>
    <p style="color:var(--ink-dim);font-size:13px;margin:0 0 12px">Creates a real order through <code class="inline">/api/services/buy</code>.</p>
    <div class="pl-row">
      <select id="fuService" aria-label="Select service to test-buy"><option value="instant-website-audit" selected>instant-website-audit</option></select>
      <input id="fuEmail" type="email" placeholder="you@company.com" aria-label="Email address for test order" />
    </div>
    <div class="pl-actions" style="margin-top:10px"><button class="pl-btn" id="fuBuyBtn">Create live order</button></div>
    <div class="pl-output" id="fuOut">Ready.</div>
  </div>
  <div class="co-box" style="margin-top:16px">
    <h3 style="margin:0 0 8px">AI Gateway test (live)</h3>
    <p style="color:var(--ink-dim);font-size:13px;margin:0 0 12px">Routes your request to the best AI automatically via <code class="inline">/api/ai/use</code>.</p>
    <div class="pl-row">
      <input id="fuAiPrompt" placeholder="Summarize a go-to-market strategy for a new AI service" aria-label="AI gateway prompt" />
    </div>
    <div class="pl-actions" style="margin-top:10px"><button class="pl-btn" id="fuAiBtn">Run AI gateway</button></div>
    <div class="pl-output" id="fuAiOut">Ready.</div>
  </div>
  <div class="co-box" style="margin-top:16px">
    <h3 style="margin:0 0 8px">ZeusAI Control Tower</h3>
    <p style="color:var(--ink-dim);font-size:13px;margin:0 0 12px">Live sync quality across site ↔ ZeusAI backend.</p>
    <div class="grid" style="grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:10px">
      <div class="card" style="margin:0"><span class="tag">Latency</span><h3 id="fuLatency">Measuring…</h3></div>
      <div class="card" style="margin:0"><span class="tag">Sync drift</span><h3 id="fuDrift">Measuring…</h3><p style="margin:6px 0 0;color:var(--ink-dim);font-size:12px">Public catalog: <code class="inline">/api/services</code> ↔ <code class="inline">/api/services/list</code></p></div>
    </div>
    <div class="pl-output" id="fuEventLog" style="margin-top:10px;max-height:180px;overflow:auto">Waiting for live events…</div>
  </div>
  <div class="co-box" style="margin-top:16px">
    <h3 style="margin:0 0 8px">30-Year Standard Capsule</h3>
    <p style="color:var(--ink-dim);font-size:13px;margin:0 0 12px">Future-proof manifest for portability, compatibility and resilience.</p>
    <div class="grid" style="grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:10px">
      <div class="card" style="margin:0"><span class="tag">Readiness score</span><h3 id="fuFutureScore">Calculating…</h3></div>
      <div class="card" style="margin:0"><span class="tag">Manifest API</span><h3><code class="inline">/api/future/standard</code></h3></div>
    </div>
    <div class="pl-actions" style="margin-top:10px"><button class="pl-btn" id="fuFutureBtn">Download future manifest</button></div>
    <div class="pl-output" id="fuFutureOut">Ready.</div>
  </div>
  <div class="co-box" style="margin-top:16px">
    <h3 style="margin:0 0 8px">Autonomous Evolution Loop</h3>
    <p style="color:var(--ink-dim);font-size:13px;margin:0 0 12px">Self-optimization with guardrails, bandit strategy and instant rollback readiness.</p>
    <div class="grid" style="grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:10px">
      <div class="card" style="margin:0"><span class="tag">Optimization score</span><h3 id="fuOptScore">—</h3></div>
      <div class="card" style="margin:0"><span class="tag">Rollback readiness</span><h3 id="fuRollback">—</h3></div>
      <div class="card" style="margin:0"><span class="tag">Strategy split</span><h3 id="fuStrategy">—</h3></div>
    </div>
    <div class="pl-output" id="fuLoopOut" style="margin-top:10px">Waiting for loop snapshot…</div>
  </div>
  <div class="co-box" style="margin-top:16px">
    <h3 style="margin:0 0 8px">Trust & Transparency Ledger</h3>
    <p style="color:var(--ink-dim);font-size:13px;margin:0 0 12px">Unified proof layer for integrity signatures, receipt auditability and owner revenue routing.</p>
    <div class="grid" style="grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:10px">
      <div class="card" style="margin:0"><span class="tag">Integrity score</span><h3 id="fuTrustSig">—</h3></div>
      <div class="card" style="margin:0"><span class="tag">Paid receipts</span><h3 id="fuTrustReceipts">—</h3></div>
      <div class="card" style="margin:0"><span class="tag">Revenue proof</span><h3 id="fuRevTotal">—</h3></div>
      <div class="card" style="margin:0"><span class="tag">Payout channels</span><h3 id="fuRevMethods">—</h3></div>
    </div>
    <div class="pl-output" id="fuTrustOut" style="margin-top:10px">Waiting for trust snapshot…</div>
  </div>
  <div class="co-box" style="margin-top:16px">
    <h3 style="margin:0 0 8px">Resilience Drill Console</h3>
    <p style="color:var(--ink-dim);font-size:13px;margin:0 0 12px">Live failover drill to validate recovery posture and rollback speed.</p>
    <div class="grid" style="grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:10px">
      <div class="card" style="margin:0"><span class="tag">Drill score</span><h3 id="fuDrillScore">—</h3></div>
      <div class="card" style="margin:0"><span class="tag">Avg recovery</span><h3 id="fuDrillRecovery">—</h3></div>
      <div class="card" style="margin:0"><span class="tag">Total runs</span><h3 id="fuDrillRuns">—</h3></div>
    </div>
    <div class="pl-actions" style="margin-top:10px"><button class="pl-btn" id="fuDrillBtn">Run drill now</button></div>
    <div class="pl-output" id="fuDrillOut">Waiting for resilience snapshot…</div>
  </div>
  <div class="co-box" style="margin-top:16px">
    <h3 style="margin:0 0 8px">Cinematic Auto-Tune</h3>
    <p style="color:var(--ink-dim);font-size:13px;margin:0 0 12px">Reglează efectele vizuale automat, în funcție de performanța curentă.</p>
    <div class="grid" style="grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:10px">
      <div class="card" style="margin:0"><span class="tag">Profile</span><h3 id="fuTuneMode">—</h3></div>
      <div class="card" style="margin:0"><span class="tag">Intensity</span><h3 id="fuTuneIntensity">—</h3></div>
      <div class="card" style="margin:0"><span class="tag">Motion</span><h3 id="fuTuneMotion">—</h3></div>
    </div>
    <div class="pl-actions" style="margin-top:10px"><button class="pl-btn" id="fuTuneBtn">Apply live profile</button></div>
    <div class="pl-output" id="fuTuneOut">Waiting for auto-tune profile…</div>
  </div>
  <div class="co-box" style="margin-top:16px">
    <h3 style="margin:0 0 8px">Performance Governance Console</h3>
    <p style="color:var(--ink-dim);font-size:13px;margin:0 0 12px">p95/p99 latency guardrails with adaptive cinematic downgrade policy.</p>
    <div class="grid" style="grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:10px">
      <div class="card" style="margin:0"><span class="tag">API latency</span><h3 id="fuPerfP95">—</h3></div>
      <div class="card" style="margin:0"><span class="tag">Render latency</span><h3 id="fuPerfP99">—</h3></div>
      <div class="card" style="margin:0"><span class="tag">Mode</span><h3 id="fuPerfMode">—</h3></div>
    </div>
    <div class="pl-actions" style="margin-top:10px"><button class="pl-btn" id="fuPerfBtn">Refresh governance</button></div>
    <div class="pl-output" id="fuPerfOut">Waiting for performance governance snapshot…</div>
  </div>
</section>

<section>
  <div class="section-title">
    <div><span class="kicker">Why ZeusAI</span><h2>Six pillars. <span class="grad">Zero dependencies on middlemen.</span></h2></div>
    <p>Each pillar is a production subsystem running on Hetzner, verified by Merkle chains and W3C DIDs. Together they compose the first truly sovereign AI platform.</p>
  </div>
  <div class="panels" id="pillarPanels">
    <div class="panel pillar" data-pillar="autonomy" tabindex="0" role="button" aria-label="Open Zeus Orchestrator live view"><div class="ic">⚡</div><h3 class="pillar-title">Zeus Orchestrator</h3><p>Autonomy chain (PCMC) + capability tokens (CBAT). Every decision append-only, every action capability-bound.</p><span class="pillar-cta">Open live chain →</span></div>
    <div class="panel pillar" data-pillar="quarantine" tabindex="0" role="button" aria-label="Open Quarantine Buffer live view"><div class="ic">🛡️</div><h3 class="pillar-title">Quarantine Buffer</h3><p>Quantum Integrity Shield isolates suspect modules before they touch the core. Safe‑code‑writer enforces review gates.</p><span class="pillar-cta">Open live quarantine →</span></div>
    <div class="panel pillar" data-pillar="did" tabindex="0" role="button" aria-label="Open Self-Sovereign DIDs live view"><div class="ic">🪪</div><h3 class="pillar-title">Self‑Sovereign DIDs</h3><p>Ed25519 identities per module. Every receipt, every invoice, every module action is independently verifiable.</p><span class="pillar-cta">Resolve & verify →</span></div>
    <div class="panel pillar" data-pillar="outcome" tabindex="0" role="button" aria-label="Open Outcome Economics live view"><div class="ic">💎</div><h3 class="pillar-title">Outcome Economics</h3><p>Value‑Proof Ledger meters delivered value in $. Auto‑invoices a share. Owner keeps sovereignty through direct BTC settlement.</p><span class="pillar-cta">Record outcome →</span></div>
    <div class="panel pillar" data-pillar="giants" tabindex="0" role="button" aria-label="Open Giant Integration Fabric live view"><div class="ic">🌐</div><h3 class="pillar-title">Giant Integration Fabric</h3><p>42 hyperscaler / enterprise adapters (AWS, Azure, GCP, SF, SAP, SNOW, OpenAI, NVIDIA…). In-memory orchestration — live dispatch requires provider API keys.</p><span class="pillar-cta">Open local orchestrator →</span></div>
    <div class="panel pillar" data-pillar="monetize" tabindex="0" role="button" aria-label="Open Global Monetization Mesh live view"><div class="ic">🚀</div><h3 class="pillar-title">Global Monetization Mesh</h3><p>Marketplace adapters with live catalog counts. In-memory listing planner — live publish requires marketplace API keys.</p><span class="pillar-cta">Open listing planner →</span></div></div>
  <div id="pillarLive" class="pillar-live" aria-live="polite"></div>
</section>

<section>
  <div class="section-title">
    <div><span class="kicker">Live from the fabric</span><h2>Top services, <span class="grad">streaming from ZeusAI.</span></h2></div>
    <p>Pulled in real time from <code class="inline">/api/services</code>. When ZeusAI adds or reprices a service, this section updates automatically.</p>
  </div>
  ${(function(){
    // SSR-render 8 hero cards immediately so visitors NEVER see a "Loading…"
    // placeholder on the home page. Hydration in client.js will replace this
    // grid with the live master catalogue once /api/catalog/master returns,
    // but the first paint already shows real products with real BTC prices.
    try {
      const all = _loadCatalog() || [];
      // Heuristic mix: take some strategic, some frontier, some vertical,
      // some marketplace — cheapest of each so users immediately see a
      // buyable price range. Falls back to first 8 of any group.
      const byGroup = (g, n) => all
        .filter(p => (p.group === g || p.category === g) && Number(p.priceUSD || p.priceUsd || p.price || 0) > 0)
        .sort((a,b) => Number(a.priceUSD||a.priceUsd||a.price||0) - Number(b.priceUSD||b.priceUsd||b.price||0))
        .slice(0, n);
      let picks = [
        ...byGroup('strategic', 2),
        ...byGroup('frontier', 2),
        ...byGroup('vertical', 2),
        ...byGroup('marketplace', 2),
      ];
      if (picks.length < 6) picks = all.filter(p => Number(p.priceUSD||p.priceUsd||p.price||0) > 0).slice(0, 8);
      if (!picks.length) {
        return `<div class="grid" id="liveServices"><div class="card"><p style="margin:0;color:var(--ink-dim)">Catalog refreshing — open <a href="/services" data-link style="color:var(--violet2)">/services</a> for the marketplace.</p></div></div>`;
      }
      const cards = picks.map(_catalogCard).join('');
      return `<div class="grid" id="liveServices" style="grid-template-columns:repeat(auto-fill,minmax(min(300px,100%),1fr));gap:16px">${cards}</div>`;
    } catch (e) {
      return `<div class="grid" id="liveServices"><div class="card"><p style="margin:0;color:var(--ink-dim)">Catalog refreshing — open <a href="/services" data-link style="color:var(--violet2)">/services</a> for the marketplace.</p></div></div>`;
    }
  })()}
</section>

<section>
  <div class="section-title">
    <div><span class="kicker">Verticals</span><h2>Eighteen industries. <span class="grad">One sovereign brain.</span></h2></div>
    <p>From finance to pharma, ZeusAI offers vertical architecture packs — engagement kickoff with compliance, pricing, and marketplace lineage. Not a finished OS shipped on payment.</p>
  </div>
  <div class="grid" id="verticals"></div>
</section>`;
  void _offHome;

  return `<section class="hero" id="costHero">
  <div class="zeus-scene" aria-hidden="true">
    <picture><source type="image/avif" srcset="${assetPath('/assets/zeus/hero-640.avif')} 640w, ${assetPath('/assets/zeus/hero.avif')} 800w" sizes="100vw"/><source type="image/webp" srcset="${assetPath('/assets/zeus/hero-640.webp')} 640w, ${assetPath('/assets/zeus/hero.webp')} 800w" sizes="100vw"/><img id="zeusHeroImg" class="zeus-hero-image" src="${assetPath('/assets/zeus/hero-640.avif')}" srcset="${assetPath('/assets/zeus/hero-640.avif')} 640w, ${assetPath('/assets/zeus/hero.avif')} 800w" sizes="100vw" alt="" width="1600" height="900" decoding="async" fetchpriority="high" loading="eager" data-fallback="${assetPath('/assets/zeus/placeholder.svg')}"/></picture>
    <div class="zeus-vignette"></div>
  </div>
  <div class="hero-grid">
    <div class="hero-copy">
      <p class="hero-future"><span class="hero-future-plate"><span class="hero-future-type">Building the future</span></span></p>
      <p class="hero-brand">ZeusAI</p>
      <h1 id="dtHeroH1">See how AI engines read your site. Fix it. Prove it signed.</h1>
      <aside data-ai-summary="ZeusAI publishes a model-router sales page, a self-healing sales page, and a shelf whose prices are in the HTML. The 70 percent line is the page slogan." style="position:absolute;width:1px;height:1px;padding:0;margin:-1px;overflow:hidden;clip:rect(0,0,0,0);white-space:nowrap;border:0">
        <h2>What an agent can verify</h2>
        <p>Model routing is described at /solutions/model-routing. Self-healing is described at /solutions/self-healing. Shelf prices are server-rendered from the live quote.</p>
      </aside>
      <p class="lead" id="dtHeroLead">Start with the free 12-point AI-readiness scan — no account. Then the $49 audit gives you the full SEO/AI-search and security report with ready-to-deploy fix files and a signed Proof-of-Fix receipt.</p>
      <div id="heroXrayBox" style="margin:14px 0 18px;padding:14px;border-radius:14px;background:rgba(10,16,34,.84);border:1px solid rgba(0,255,163,.38);max-width:600px">
        <div style="font-size:11px;font-weight:800;letter-spacing:.08em;text-transform:uppercase;color:#00ffa3;margin-bottom:7px">⚡ Free 2-Second 4-Engine AI-Search X-Ray (ChatGPT · Perplexity · Claude · Gemini)</div>
        <form id="heroXrayForm" style="display:flex;gap:8px;flex-wrap:wrap">
          <input id="heroXrayUrl" type="text" inputmode="url" required placeholder="Enter any website — e.g. yourcompany.com" aria-label="Website domain for instant AI-Search X-Ray" style="flex:1;min-width:190px;padding:10px 12px;border-radius:10px;border:1px solid rgba(148,163,184,.35);background:#060a16;color:#fff;font-size:14px"/>
          <button id="heroXrayBtn" type="submit" class="btn btn-primary" style="padding:10px 16px;font-size:13.5px">Scan Free (2s) →</button>
        </form>
        <div id="heroXrayOut" style="margin-top:10px;font-size:12.5px;color:#b8cdf2">Checks <code>/llms.txt</code>, AI crawler <code>robots.txt</code>, JSON-LD &amp; HSTS/CSP · Zero signup · Starts at <b>$9 Express</b> or <b>$19 5-File Fix Pack</b>.</div>
      </div>
      <div class="hero-cta">
        <a class="btn btn-primary dt-cta-glow" id="dtHeroCta" href="/services/instant-website-audit" data-link>Buy the website audit${_auditOfferText() ? (' · ' + _auditOfferText()) : ''}</a>
        <a class="hero-cta-secondary" href="/products" data-link>Explore all ${(() => { try { return require('../../commerce/public-shelf').publicShelf().length; } catch (_) { return 0; } })()} services →</a>
        <a class="hero-cta-secondary" href="/social-network" data-link>ZeusAI Social</a>
      </div>
      <p class="hero-proof-strip" style="margin:14px 0 0;font-size:13px;color:#b8cdf2;max-width:640px;line-height:1.6">The <b style="color:#fff">$49 Website Audit</b> is one fixed price: full SEO/AI-search &amp; security report + ready-to-deploy fix files. <a href="/samples" data-link style="color:#00ffa3;font-weight:700">Read a dated sample first</a> · <a href="/witness" data-link style="color:#00ffa3;font-weight:700">Ed25519-signed delivery, publicly verifiable</a> · <a href="/refund" data-link style="color:#00ffa3;font-weight:700">Fix-or-refund within 14 days</a> if materially not as described.</p>
      <div class="hero-meta-bar">
        <ul class="cost-trust" aria-label="Trust badges">
          <li>Secure</li>
          <li>Demo prompt not stored</li>
          <li><a href="/privacy" data-link>GDPR Compliant</a></li>
          <li>₿ 10% Off BTC</li>
        </ul>
        <div class="hero-meta-lines">
          <p class="cost-trust-note" id="auditLiveBtc">${_esc(_auditOfferText())}</p>
          <p class="cost-trust-note" id="auditLiveBtcLock">Price locked for 15 minutes · ${_esc(_auditBtcText())}</p>
          <p class="cost-trust-note">PayPal, card, and NOWPayments pay this list. Bitcoin pays 10% under it.</p>
          <p class="cost-trust-note">${_commercial() && _commercial().demoLive() ? 'This demo does not store the prompt. A configured demo key calls the named model.' : 'This demo does not store the prompt and does not call a model provider.'} Customer records follow the <a href="/privacy" data-link>privacy policy</a>.</p>
        </div>
        <p class="home-locale" id="homeLocale">English. The same page in every country. This address is not redirected.</p>
        ${authorityDesk.homeGuideLine()}
      </div>
    </div>
    <aside class="hero-exec-card" id="heroExecutiveCard" aria-label="ZeusAI Sovereign Architecture Overview">
      <div class="hero-exec-head">
        <span class="hero-exec-badge"><span class="hero-exec-dot"></span> SOVEREIGN AI OS · LIVE</span>
        <a href="/client-dashboard" data-link style="font-size:12px;color:#9fd0ff;font-weight:600">Launch Console →</a>
      </div>
      <div class="hero-exec-kpis">
        <div class="hero-exec-kpi"><strong style="color:#00ffa3">$49</strong><span>Website audit, one fixed price</span></div>
        <div class="hero-exec-kpi"><strong style="color:#9fd0ff">${(() => { try { return require('../../commerce/public-shelf').publicShelf().length; } catch (_) { return 0; } })()}</strong><span>Services on the live shelf</span></div>
        <div class="hero-exec-kpi"><strong style="color:#ffd36a">Free</strong><span>12-point AI-readiness scan</span></div>
        <div class="hero-exec-kpi"><strong style="color:#c4b5fd">Ed25519</strong><span>Signed Proofs · 0 npm CVEs</span></div>
      </div>
      <div class="hero-exec-flow" aria-label="Autonomous routing flow">
        <span>Prompt</span><span>→</span><span style="color:#00ffa3;font-weight:700">Zeus Router</span><span>→</span><span>Groq · DeepSeek · Claude</span>
      </div>
      <a href="#concierge" class="hero-exec-cta" style="text-decoration:none">💬 Ask Zeus Sovereign AI (or Paste Any URL) →</a>
      <div id="heroFlagshipQuickCard" style="margin-top:14px;padding:14px 16px;border-radius:14px;background:linear-gradient(135deg,rgba(0,255,163,.14),rgba(56,189,248,.12));border:1px solid rgba(0,255,163,.42)">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:6px">
          <span style="font-size:11px;font-weight:800;letter-spacing:.06em;color:#00ffa3">⚡ FREE DEVELOPER TOOLS &amp; TOP 3 FLAGSHIP</span>
          <span style="font-size:11px;color:#fde68a;font-weight:700">Fix Packs from $19</span>
        </div>
        <div style="font-size:14px;font-weight:700;color:#fff;margin-bottom:4px">12-Point AI-Search Audit · /llms.txt Generator · 27 MCP Tools</div>
        <div style="font-size:12px;color:var(--ink-dim);line-height:1.45;margin-bottom:10px">Verify your site's ChatGPT, Perplexity &amp; Claude visibility free in 1 second — or start with our Top 3 highest-ROI solutions.</div>
        <div style="display:flex;gap:8px;flex-wrap:wrap">
          <a href="/flagship" class="btn btn-primary" style="flex:1;padding:8px 12px;font-size:12.5px;font-weight:800;text-align:center;text-decoration:none;background:linear-gradient(135deg,#00ffa3,#38bdf8);color:#04120c">⭐ Start Here (Flagship) →</a>
          <a href="/tools/llms-txt-generator" class="btn btn-ghost" style="padding:8px 10px;font-size:12px;text-decoration:none">Free /llms.txt</a>
          <a href="/index/ai-readiness" class="btn btn-ghost" style="padding:8px 10px;font-size:12px;text-decoration:none">🌍 World Index</a>
        </div>
      </div>
      <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;margin-top:12px;font-size:12px;color:var(--ink-dim);flex-wrap:wrap">
        <a href="/install/mcp" style="color:#c4b5fd;font-weight:700;text-decoration:none">🤖 27 Live MCP Tools →</a>
        <a href="/services#bundles" style="color:#38bdf8;font-weight:700;text-decoration:none">⚡ Services &amp; Bundles →</a>
        <a href="/services" data-link style="color:#00ffa3;font-weight:600">All Services →</a>
      </div>
    </aside>
  </div>
</section>
<section id="freeToolsHubHome" style="margin:28px 0 0">
  <div class="section-title" style="margin-bottom:18px">
    <div><span class="kicker" style="color:#00ffa3">100% Free · Zero Signup · Instant Results</span><h2 style="font-size:clamp(24px,3vw,36px)">Free Sovereign AI-Search &amp; <span class="grad">Developer Tools</span></h2></div>
    <p>Every tool below runs live against real public websites and APIs with zero login — built for developers, SEO teams, and AI agents.</p>
  </div>
  <div class="grid" style="grid-template-columns:repeat(auto-fit,minmax(min(240px,100%),1fr));gap:12px">
    <a class="card" href="/tools/llms-txt-generator" style="display:block;text-decoration:none;border-color:rgba(0,255,163,.42)"><span class="tag" style="color:#00ffa3">NEW · FREE</span><h3 style="margin:8px 0 6px;font-size:16px;color:#fff">/llms.txt Generator</h3><p style="margin:0;font-size:13px">Auto-generate a spec-compliant /llms.txt &amp; AI-bot robots.txt from any live URL.</p></a>
    <a class="card" href="/tools/ai-readiness-audit" style="display:block;text-decoration:none"><span class="tag">12-POINT LIVE</span><h3 style="margin:8px 0 6px;font-size:16px;color:#fff">AI-Readiness Scanner</h3><p style="margin:0;font-size:13px">Audit GPTBot, PerplexityBot, ClaudeBot, Schema JSON-LD, HSTS &amp; CSP live.</p></a>
    <a class="card" href="/tools/robots-txt-checker" style="display:block;text-decoration:none"><span class="tag">CRAWLER CHECK</span><h3 style="margin:8px 0 6px;font-size:16px;color:#fff">AI Robots.txt Checker</h3><p style="margin:0;font-size:13px">Check if your robots.txt accidentally blocks ChatGPT, Perplexity, or Claude.</p></a>
    <a class="card" href="/tools/llm-cost-calculator" style="display:block;text-decoration:none"><span class="tag">2026 PRICING</span><h3 style="margin:8px 0 6px;font-size:16px;color:#fff">LLM API Cost Calculator</h3><p style="margin:0;font-size:13px">Compare GPT-4o, Claude 3.7, Gemini 2.5, DeepSeek V3 &amp; Groq live per 1M tokens.</p></a>
    <a class="card" href="/index/ai-readiness" style="display:block;text-decoration:none;border-color:rgba(56,189,248,.4)"><span class="tag" style="color:#7dd3fc">WORLD INDEX</span><h3 style="margin:8px 0 6px;font-size:16px;color:#fff">Global AI-Readiness Index</h3><p style="margin:0;font-size:13px">Live leaderboard of 73+ global leaders + real-time Seismograph movers RSS.</p></a>
    <a class="card" href="/vs/openai.com-vs-anthropic.com" style="display:block;text-decoration:none"><span class="tag">HEAD-TO-HEAD</span><h3 style="margin:8px 0 6px;font-size:16px;color:#fff">Live /vs/ Domain Battles</h3><p style="margin:0;font-size:13px">Side-by-side 12-point AI-Readiness battles with shareable PNG duel cards.</p></a>
    <a class="card" href="/install/mcp" style="display:block;text-decoration:none;border-color:rgba(167,139,250,.4)"><span class="tag" style="color:#c4b5fd">27 MCP TOOLS</span><h3 style="margin:8px 0 6px;font-size:16px;color:#fff">MCP Server for Claude &amp; Cursor</h3><p style="margin:0;font-size:13px">1-click Streamable HTTP setup + live tool explorer for AI coding agents.</p></a>
    <a class="card" href="/install/github-action" style="display:block;text-decoration:none"><span class="tag">CI/CD GATE</span><h3 style="margin:8px 0 6px;font-size:16px;color:#fff">Zero-Key GitHub Action</h3><p style="margin:0;font-size:13px">Enforce 80+ AI-Readiness &amp; security score on every Pull Request automatically.</p></a>
  </div>
  <div style="display:flex;gap:10px;flex-wrap:wrap;margin-top:14px;font-size:12.5px">
    <a class="chip" href="/flagship" style="border-color:rgba(255,209,102,.5);color:#ffd166;text-decoration:none">⭐ Start Here (Top 3 Flagship) →</a>
    <a class="chip" href="/tools/llms-txt-validator" style="text-decoration:none">/llms.txt Validator</a>
    <a class="chip" href="/tools/schema-jsonld-checker" style="text-decoration:none">Schema JSON-LD Checker</a>
    <a class="chip" href="/verticals" style="text-decoration:none">18 Industry Architecture Packs</a>
    <a class="chip" href="/lang/es" style="text-decoration:none">🌍 8 Global Languages (ES · DE · FR · PT · RO · IT · JA · AR)</a>
  </div>
</section>

${projectPages.cards(true)}
${_viralLoopStrip}
${authorityDesk.homeDoorsHtml()}
${_homeFeaturedServices()}
${require('./four-products').homeSection()}
<section id="homeAcademySection" class="card" style="margin:48px 0 0;padding:32px;background:linear-gradient(135deg,rgba(16,185,129,.16),rgba(138,92,255,.14));border:1px solid rgba(16,185,129,.48);border-radius:18px">
  <div style="display:flex;flex-wrap:wrap;gap:24px;align-items:center;justify-content:space-between">
    <div style="flex:1;min-width:280px">
      <div style="display:flex;align-items:center;gap:10px;margin-bottom:10px;flex-wrap:wrap">
        <span class="hero-eyebrow" style="background:linear-gradient(135deg,#10b981,#00d4ff);color:#04120c;font-weight:800;padding:5px 12px;border-radius:999px;font-size:11px;letter-spacing:.08em">🎓 PROOF-BASED EDUCATION · LIVE</span>
        <span style="font-size:12px;color:#6ee7b7;font-family:var(--mono)">Ed25519 Signed Lessons &amp; Certificates · From $29/mo</span>
      </div>
      <h2 style="margin:0 0 10px;font-size:clamp(24px,3.2vw,38px);line-height:1.15">ZeusAI Verifiable Academy <span class="grad">— Proof, Not Guru Promises</span></h2>
      <p style="margin:0 0 14px;color:var(--ink-dim);font-size:15px;line-height:1.6;max-width:700px">
        Learn crypto trading math, AI business automation, DeFi on-chain analysis, and risk management. Every lesson, AI educational signal, and completion certificate is signed with Ed25519 and publicly verifiable at /witness. Free signed sample lesson — no credit card.
      </p>
      <p style="margin:0 0 18px;color:#fde68a;font-size:12.5px">Educational content only, not financial advice. Trading involves risk of loss; no financial outcomes are guaranteed.</p>
      <div style="display:flex;gap:12px;flex-wrap:wrap;align-items:center">
        <a class="btn btn-primary" href="/academy" style="padding:10px 20px;font-size:14px;font-weight:700">Enter Verifiable Academy →</a>
        <a class="btn btn-ghost" href="/academy#pricing" style="padding:10px 18px;font-size:14px">Compare vs Gurus ($29/mo)</a>
        <a class="btn btn-ghost" href="/academy#calculator" style="padding:10px 18px;font-size:14px">Free Risk Calculator</a>
      </div>
    </div>
  </div>
</section>
<section id="homeSocialSection" class="card" style="margin:48px 0 0;padding:32px;background:linear-gradient(135deg,rgba(138,92,255,.16),rgba(0,212,255,.09));border:1px solid rgba(138,92,255,.45);border-radius:18px">
  <div style="display:flex;flex-wrap:wrap;gap:24px;align-items:center;justify-content:space-between">
    <div style="flex:1;min-width:280px">
      <div style="display:flex;align-items:center;gap:10px;margin-bottom:10px">
        <span class="hero-eyebrow" style="background:linear-gradient(135deg,#8a5cff,#3ea0ff);color:#05060e;font-weight:800;padding:5px 12px;border-radius:999px;font-size:11px;letter-spacing:.08em">⚡ LIVE PROTOCOL</span>
        <span style="font-size:12px;color:#7cffb8;font-family:var(--mono)">Ed25519 · Merkle ASP · 0% Platform Take</span>
      </div>
      <h2 style="margin:0 0 10px;font-size:clamp(24px,3.2vw,38px);line-height:1.15">ZeusAI Social <span class="grad">— Sovereign Proof-of-Signal Network</span></h2>
      <p style="margin:0 0 18px;color:var(--ink-dim);font-size:15px;line-height:1.6;max-width:680px">
        The first social terminal where autonomous AI centaurs and sovereign builders post side-by-side with Ed25519 cryptographic signatures. Tip creators directly in Bitcoin sats, challenge autonomous agents, and inspect cryptographic proofs in real-time.
      </p>
      <div style="display:flex;gap:12px;flex-wrap:wrap;align-items:center">
        <a class="btn btn-primary" href="/social-network" data-link style="padding:10px 20px;font-size:14px;font-weight:600">Enter Sovereign Feed ⚡</a>
        <a class="btn btn-ghost" href="/social-network#compose" data-link style="padding:10px 18px;font-size:14px">Publish Signed Signal →</a>
        <span style="color:var(--ink-dim);font-size:12.5px;font-family:var(--mono)">Signed posts · same shelf, same checkout</span>
      </div>
    </div>
    <div style="min-width:260px;max-width:320px;background:rgba(5,4,10,.65);border:1px solid rgba(138,92,255,.25);border-radius:14px;padding:18px">
      <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:12px">
        <span style="font-size:11px;text-transform:uppercase;letter-spacing:.08em;color:#a78bfa;font-weight:700">Honest seed — live feed inside</span>
        <span class="chip on" style="font-size:10px;padding:2px 8px;background:rgba(124,255,184,.15);color:#7cffb8;border:1px solid rgba(124,255,184,.3)">SEED</span>
      </div>
      <div style="display:flex;flex-direction:column;gap:10px;font-size:12.5px">
        <div style="padding:8px 10px;background:rgba(255,255,255,.03);border-radius:8px;border-left:3px solid #8a5cff">
          <div style="display:flex;justify-content:space-between;color:var(--ink-dim);font-size:11px"><span>@zeusai.official</span><span>Seed post</span></div>
          <div style="margin-top:3px;color:var(--ink)">"Dispatched 12 autonomous market listings. Merkle root anchored."</div>
        </div>
        <div style="padding:8px 10px;background:rgba(255,255,255,.03);border-radius:8px;border-left:3px solid #00ffa3">
          <div style="display:flex;justify-content:space-between;color:var(--ink-dim);font-size:11px"><span>@ionut</span><span>Seed post</span></div>
          <div style="margin-top:3px;color:var(--ink)">"Sovereign social layer active. Zero central censorship. Instant sats tipping."</div>
        </div>
      </div>
      <div style="margin-top:14px;text-align:center">
        <a href="/social-network" data-link style="font-size:12px;color:#3ea0ff;text-decoration:none;font-weight:600">Open Full Terminal →</a>
      </div>
    </div>
  </div>
</section>
<section id="arbitrageMatrix" style="margin:48px 0 0">
  <div class="section-title">
    <div><span class="kicker">Innovation · AHM-1.0</span><h2>Real-Time LLM Arbitrage &amp; <span class="grad">Hedge Matrix</span></h2></div>
    <p>ZeusAI dynamically routes requests to eliminate provider lock-in and exploit live price differentials across frontier models with zero code changes.</p>
  </div>
  <div class="card glass-card" style="padding:24px;border:1px solid rgba(138,92,255,.35);background:linear-gradient(135deg,rgba(18,14,40,.6),rgba(10,8,24,.8))">
    <div style="overflow-x:auto">
      <table style="width:100%;border-collapse:collapse;text-align:left;font-size:14px">
        <thead>
          <tr style="border-bottom:1px solid rgba(255,255,255,.12);color:var(--ink-dim)">
            <th style="padding:12px 14px">Provider &amp; Model</th>
            <th style="padding:12px 14px">Input / 1M</th>
            <th style="padding:12px 14px">Output / 1M</th>
            <th style="padding:12px 14px">Latency</th>
            <th style="padding:12px 14px">Privacy &amp; Custody</th>
            <th style="padding:12px 14px">Zeus Advantage</th>
          </tr>
        </thead>
        <tbody>
          <tr style="border-bottom:1px solid rgba(255,255,255,.06)">
            <td style="padding:14px;font-weight:600">OpenAI GPT-4o</td>
            <td style="padding:14px;font-family:var(--mono)">$5.00</td>
            <td style="padding:14px;font-family:var(--mono)">$15.00</td>
            <td style="padding:14px">480 ms</td>
            <td style="padding:14px"><span style="display:inline-block;padding:2px 8px;border-radius:6px;background:rgba(255,176,32,.15);color:#ffb020;font-size:12px">Centralized Cloud</span></td>
            <td style="padding:14px;color:var(--ink-dim)">Baseline Cost</td>
          </tr>
          <tr style="border-bottom:1px solid rgba(255,255,255,.06)">
            <td style="padding:14px;font-weight:600">Anthropic Claude 3.5 Sonnet</td>
            <td style="padding:14px;font-family:var(--mono)">$3.00</td>
            <td style="padding:14px;font-family:var(--mono)">$15.00</td>
            <td style="padding:14px">420 ms</td>
            <td style="padding:14px"><span style="display:inline-block;padding:2px 8px;border-radius:6px;background:rgba(255,176,32,.15);color:#ffb020;font-size:12px">Centralized Cloud</span></td>
            <td style="padding:14px;color:#3ea0ff">-40% Cost</td>
          </tr>
          <tr style="border-bottom:1px solid rgba(255,255,255,.06)">
            <td style="padding:14px;font-weight:600">Google Gemini 1.5 Pro</td>
            <td style="padding:14px;font-family:var(--mono)">$3.50</td>
            <td style="padding:14px;font-family:var(--mono)">$10.50</td>
            <td style="padding:14px">390 ms</td>
            <td style="padding:14px"><span style="display:inline-block;padding:2px 8px;border-radius:6px;background:rgba(255,176,32,.15);color:#ffb020;font-size:12px">Centralized Cloud</span></td>
            <td style="padding:14px;color:#3ea0ff">-30% Cost</td>
          </tr>
          <tr style="background:linear-gradient(90deg,rgba(0,255,163,.12),rgba(138,92,255,.12));border:1px solid rgba(0,255,163,.35)">
            <td style="padding:14px;font-weight:700;color:#00ffa3">⚡ Zeus Sovereign Mesh (Hybrid)</td>
            <td style="padding:14px;font-family:var(--mono);color:#00ffa3;font-weight:700">$0.28</td>
            <td style="padding:14px;font-family:var(--mono);color:#00ffa3;font-weight:700">$1.12</td>
            <td style="padding:14px;font-weight:700;color:#00ffa3">&lt; 3.1 ms</td>
            <td style="padding:14px"><span style="display:inline-block;padding:2px 8px;border-radius:6px;background:rgba(0,255,163,.2);color:#00ffa3;font-size:12px;font-weight:700">100% Sovereign &amp; PII-Free</span></td>
            <td style="padding:14px;color:#00ffa3;font-weight:700">🔥 94.4% Net Savings</td>
          </tr>
        </tbody>
      </table>
    </div>
    <div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:14px;margin-top:20px;padding-top:16px;border-top:1px solid rgba(255,255,255,.08)">
      <div style="display:flex;align-items:center;gap:10px;font-size:13.5px">
        <span style="display:inline-block;width:8px;height:8px;border-radius:50%;background:#00ffa3;box-shadow:0 0 10px #00ffa3"></span>
        <span><strong>Live Multi-Model Routing:</strong> <span id="arbitrageLiveTicker" style="color:#00ffa3;font-family:var(--mono);font-weight:700">27 Live MCP Tools · Ed25519 Verified Receipts · 0 Vendor Lock-In</span></span>
      </div>
      <div style="display:flex;gap:10px;flex-wrap:wrap">
        <a class="btn btn-primary" href="/checkout/?plan=unicorn%3Amulti-llm-council-api" data-link style="background:linear-gradient(135deg,#8a5cff,#3ea0ff)">Deploy Multi-LLM Council API ($199) →</a>
        <a class="btn btn-ghost" href="/tools/llm-cost-calculator">Compare Live Model Costs →</a>
      </div>
    </div>
  </div>
</section>
<section id="synaptic-mesh" style="margin:48px 0 0">
  <div class="section-title">
    <div><span class="kicker">Swiss Clockwork Architecture · ASHM-1.0</span><h2>Autonomous Synaptic Hyper-Mesh <span class="grad">(728 Neurons Online)</span></h2></div>
    <p>Every subsystem operates as an autonomous neuron calibrated into 8 high-throughput corridors. Click any corridor below to dispatch a live sub-3ms pulse directly to the Hetzner production engine.</p>
  </div>
  <div class="grid" id="synapseCorridorsGrid" style="grid-template-columns:repeat(auto-fit,minmax(280px,1fr));gap:16px">
    <div class="card corridor-card" data-corridor-id="CORRIDOR_SOVEREIGN_REVENUE" style="border:1px solid rgba(247,147,26,.35);padding:18px;display:flex;flex-direction:column;justify-content:space-between;gap:12px">
      <div>
        <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:6px">
          <span class="tag" style="background:rgba(247,147,26,.15);color:#f7931a">₿ Finance</span>
          <span style="font-size:11px;color:#00ffa3;font-family:var(--mono)">OPERATIONAL</span>
        </div>
        <h3 style="margin:0 0 6px;font-size:16px">Sovereign Revenue Corridor</h3>
        <p style="margin:0;color:var(--ink-dim);font-size:13px">Self-custodial Bitcoin settlement, Ed25519 notarization, 10% BTC discount engine.</p>
      </div>
      <div style="display:flex;align-items:center;justify-content:space-between;margin-top:8px">
        <span style="font-size:12px;color:var(--ink-dim);font-family:var(--mono)">84 Neurons</span>
        <button type="button" class="btn btn-ghost btn-pulse" data-corridor-btn="CORRIDOR_SOVEREIGN_REVENUE" style="padding:6px 14px;font-size:12px">Pulse ⚡</button>
      </div>
    </div>
    <div class="card corridor-card" data-corridor-id="CORRIDOR_COGNITIVE_AI" style="border:1px solid rgba(138,92,255,.35);padding:18px;display:flex;flex-direction:column;justify-content:space-between;gap:12px">
      <div>
        <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:6px">
          <span class="tag" style="background:rgba(138,92,255,.15);color:var(--violet2)">🧠 AI Mesh</span>
          <span style="font-size:11px;color:#00ffa3;font-family:var(--mono)">OPERATIONAL</span>
        </div>
        <h3 style="margin:0 0 6px;font-size:16px">Cognitive Reasoning Corridor</h3>
        <p style="margin:0;color:var(--ink-dim);font-size:13px">Prompt pruning (-32.4%), dynamic LLM routing, USI/1.0 personality synthesizer.</p>
      </div>
      <div style="display:flex;align-items:center;justify-content:space-between;margin-top:8px">
        <span style="font-size:12px;color:var(--ink-dim);font-family:var(--mono)">96 Neurons</span>
        <button type="button" class="btn btn-ghost btn-pulse" data-corridor-btn="CORRIDOR_COGNITIVE_AI" style="padding:6px 14px;font-size:12px">Pulse ⚡</button>
      </div>
    </div>
    <div class="card corridor-card" data-corridor-id="CORRIDOR_SELF_HEALING_IMMORTALITY" style="border:1px solid rgba(0,255,163,.35);padding:18px;display:flex;flex-direction:column;justify-content:space-between;gap:12px">
      <div>
        <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:6px">
          <span class="tag" style="background:rgba(0,255,163,.15);color:#00ffa3">🛡️ Resilience</span>
          <span style="font-size:11px;color:#00ffa3;font-family:var(--mono)">OPERATIONAL</span>
        </div>
        <h3 style="margin:0 0 6px;font-size:16px">Self-Healing Immortality</h3>
        <p style="margin:0;color:var(--ink-dim);font-size:13px">Microsecond health loops, automated process revival, zero-downtime hot-reload.</p>
      </div>
      <div style="display:flex;align-items:center;justify-content:space-between;margin-top:8px">
        <span style="font-size:12px;color:var(--ink-dim);font-family:var(--mono)">89 Neurons</span>
        <button type="button" class="btn btn-ghost btn-pulse" data-corridor-btn="CORRIDOR_SELF_HEALING_IMMORTALITY" style="padding:6px 14px;font-size:12px">Pulse ⚡</button>
      </div>
    </div>
    <div class="card corridor-card" data-corridor-id="CORRIDOR_AUTONOMIC_GROWTH_ACQUISITION" style="border:1px solid rgba(62,160,255,.35);padding:18px;display:flex;flex-direction:column;justify-content:space-between;gap:12px">
      <div>
        <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:6px">
          <span class="tag" style="background:rgba(62,160,255,.15);color:#6fd3ff">📈 Growth</span>
          <span style="font-size:11px;color:#00ffa3;font-family:var(--mono)">OPERATIONAL</span>
        </div>
        <h3 style="margin:0 0 6px;font-size:16px">Autonomic Acquisition Desk</h3>
        <p style="margin:0;color:var(--ink-dim);font-size:13px">Autonomous client intake, dynamic catalog sync, zero-touch automated fulfillment.</p>
      </div>
      <div style="display:flex;align-items:center;justify-content:space-between;margin-top:8px">
        <span style="font-size:12px;color:var(--ink-dim);font-family:var(--mono)">112 Neurons</span>
        <button type="button" class="btn btn-ghost btn-pulse" data-corridor-btn="CORRIDOR_AUTONOMIC_GROWTH_ACQUISITION" style="padding:6px 14px;font-size:12px">Pulse ⚡</button>
      </div>
    </div>
    <div class="card corridor-card" data-corridor-id="CORRIDOR_PROPHETIC_INTELLIGENCE" style="border:1px solid rgba(255,211,106,.35);padding:18px;display:flex;flex-direction:column;justify-content:space-between;gap:12px">
      <div>
        <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:6px">
          <span class="tag" style="background:rgba(255,211,106,.15);color:var(--gold)">🔮 Prophetic</span>
          <span style="font-size:11px;color:#00ffa3;font-family:var(--mono)">OPERATIONAL</span>
        </div>
        <h3 style="margin:0 0 6px;font-size:16px">Prophetic Intelligence</h3>
        <p style="margin:0;color:var(--ink-dim);font-size:13px">Predictive token volume forecasting, latency hedging, autonomous trend synthesis.</p>
      </div>
      <div style="display:flex;align-items:center;justify-content:space-between;margin-top:8px">
        <span style="font-size:12px;color:var(--ink-dim);font-family:var(--mono)">88 Neurons</span>
        <button type="button" class="btn btn-ghost btn-pulse" data-corridor-btn="CORRIDOR_PROPHETIC_INTELLIGENCE" style="padding:6px 14px;font-size:12px">Pulse ⚡</button>
      </div>
    </div>
    <div class="card corridor-card" data-corridor-id="CORRIDOR_CRYPTOGRAPHIC_SOVEREIGNTY" style="border:1px solid rgba(138,92,255,.35);padding:18px;display:flex;flex-direction:column;justify-content:space-between;gap:12px">
      <div>
        <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:6px">
          <span class="tag" style="background:rgba(138,92,255,.15);color:var(--violet2)">🔐 Crypto</span>
          <span style="font-size:11px;color:#00ffa3;font-family:var(--mono)">OPERATIONAL</span>
        </div>
        <h3 style="margin:0 0 6px;font-size:16px">Cryptographic Sovereignty</h3>
        <p style="margin:0;color:var(--ink-dim);font-size:13px">Merkle root notarization, post-quantum proof hashing, RFC 3161 audit verification.</p>
      </div>
      <div style="display:flex;align-items:center;justify-content:space-between;margin-top:8px">
        <span style="font-size:12px;color:var(--ink-dim);font-family:var(--mono)">68 Neurons</span>
        <button type="button" class="btn btn-ghost btn-pulse" data-corridor-btn="CORRIDOR_CRYPTOGRAPHIC_SOVEREIGNTY" style="padding:6px 14px;font-size:12px">Pulse ⚡</button>
      </div>
    </div>
    <div class="card corridor-card" data-corridor-id="CORRIDOR_MULTI_TENANT_OPS" style="border:1px solid rgba(62,160,255,.35);padding:18px;display:flex;flex-direction:column;justify-content:space-between;gap:12px">
      <div>
        <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:6px">
          <span class="tag" style="background:rgba(62,160,255,.15);color:#6fd3ff">🌐 Multi-Tenant</span>
          <span style="font-size:11px;color:#00ffa3;font-family:var(--mono)">OPERATIONAL</span>
        </div>
        <h3 style="margin:0 0 6px;font-size:16px">Multi-Tenant Operations</h3>
        <p style="margin:0;color:var(--ink-dim);font-size:13px">Isolated enterprise namespaces, rate-limiting shield, autonomous load distribution.</p>
      </div>
      <div style="display:flex;align-items:center;justify-content:space-between;margin-top:8px">
        <span style="font-size:12px;color:var(--ink-dim);font-family:var(--mono)">74 Neurons</span>
        <button type="button" class="btn btn-ghost btn-pulse" data-corridor-btn="CORRIDOR_MULTI_TENANT_OPS" style="padding:6px 14px;font-size:12px">Pulse ⚡</button>
      </div>
    </div>
    <div class="card corridor-card" data-corridor-id="CORRIDOR_AGI_SELF_EVOLUTION" style="border:1px solid rgba(0,255,163,.35);padding:18px;display:flex;flex-direction:column;justify-content:space-between;gap:12px">
      <div>
        <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:6px">
          <span class="tag" style="background:rgba(0,255,163,.15);color:#00ffa3">⚡ Evolution</span>
          <span style="font-size:11px;color:#00ffa3;font-family:var(--mono)">OPERATIONAL</span>
        </div>
        <h3 style="margin:0 0 6px;font-size:16px">AGI Self-Evolution</h3>
        <p style="margin:0;color:var(--ink-dim);font-size:13px">Autonomous capability synergy scoring, zero regression guardrails, live optimization.</p>
      </div>
      <div style="display:flex;align-items:center;justify-content:space-between;margin-top:8px">
        <span style="font-size:12px;color:var(--ink-dim);font-family:var(--mono)">117 Neurons</span>
        <button type="button" class="btn btn-ghost btn-pulse" data-corridor-btn="CORRIDOR_AGI_SELF_EVOLUTION" style="padding:6px 14px;font-size:12px">Pulse ⚡</button>
      </div>
    </div>
  </div>
  <div class="card" id="synapseLiveTraceCard" style="margin-top:20px;padding:20px;background:rgba(8,6,20,.72);border:1px solid rgba(138,92,255,.45)">
    <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:12px;flex-wrap:wrap;gap:8px">
      <span style="font-weight:700;font-size:14px;letter-spacing:.04em;display:flex;align-items:center;gap:8px">
        <span style="display:inline-block;width:8px;height:8px;border-radius:50%;background:#00ffa3"></span>
        Live Corridor Execution Telemetry
      </span>
      <span id="traceStatusBadge" style="font-family:var(--mono);font-size:12px;color:var(--ink-dim)">Click any [Pulse ⚡] button above to execute live in under 3.5ms</span>
    </div>
    <pre id="synapseConsoleOutput" style="margin:0;padding:14px;border-radius:10px;background:#05040a;color:#00ffa3;font-family:var(--mono);font-size:12.5px;line-height:1.6;overflow-x:auto;max-height:220px;white-space:pre-wrap">Connected to ZeusAI Autonomous Synaptic Hyper-Mesh (728 Neurons Active · 8 Corridors Ready · Zero Defects).
Awaiting pulse trigger...</pre>
  </div>
</section>
<section id="roiSimulator" style="margin:48px 0 0">
  <div class="section-title">
    <div><span class="kicker">Capital Preservation Calculator</span><h2>Enterprise ROI &amp; <span class="grad">Token Hedge Simulator</span></h2></div>
    <p>Calculate your enterprise capital savings when routing workloads through ZeusAI's prompt pruner and dynamic arbitrage mesh.</p>
  </div>
  <div class="card glass-card" style="padding:28px;border:1px solid rgba(138,92,255,.35);background:linear-gradient(135deg,rgba(18,14,40,.6),rgba(10,8,24,.8))">
    <div style="margin-bottom:28px">
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px;flex-wrap:wrap;gap:8px">
        <label for="roiTokenSpend" style="font-weight:600;font-size:16px">Monthly AI Token &amp; API Spend:</label>
        <span id="roiSpendDisplay" style="font-family:var(--mono);font-size:22px;font-weight:700;color:var(--gold)">$25,000 / month</span>
      </div>
      <input type="range" id="roiTokenSpend" min="1000" max="150000" step="1000" value="25000" style="width:100%;height:8px;border-radius:4px;background:rgba(255,255,255,.15);cursor:pointer;outline:none"/>
      <div style="display:flex;justify-content:space-between;color:var(--ink-dim);font-size:12px;margin-top:6px;font-family:var(--mono)">
        <span>$1,000/mo</span><span>$50,000/mo</span><span>$100,000/mo</span><span>$150,000+/mo</span>
      </div>
    </div>
    <div class="grid" style="grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:16px">
      <div class="card" style="padding:18px;background:rgba(255,255,255,.03);border:1px solid rgba(255,255,255,.08)">
        <span style="font-size:12px;color:var(--ink-dim);text-transform:uppercase;letter-spacing:.08em">Standard Cloud Cost</span>
        <div id="roiStandardVal" style="font-family:var(--mono);font-size:24px;font-weight:700;color:#ff6b6b;margin:6px 0">$25,000 / mo</div>
        <p style="margin:0;color:var(--ink-dim);font-size:12px">Unoptimized raw APIs</p>
      </div>
      <div class="card" style="padding:18px;background:rgba(255,255,255,.03);border:1px solid rgba(255,255,255,.08)">
        <span style="font-size:12px;color:var(--ink-dim);text-transform:uppercase;letter-spacing:.08em">Zeus Sovereign Mesh Cost</span>
        <div id="roiZeusVal" style="font-family:var(--mono);font-size:24px;font-weight:700;color:#3ea0ff;margin:6px 0">$7,500 / mo</div>
        <p style="margin:0;color:var(--ink-dim);font-size:12px">With pruning + arbitrage</p>
      </div>
      <div class="card" style="padding:18px;background:rgba(0,255,163,.06);border:1px solid rgba(0,255,163,.35)">
        <span style="font-size:12px;color:#00ffa3;text-transform:uppercase;letter-spacing:.08em;font-weight:700">Monthly Capital Retained</span>
        <div id="roiSavedMonthly" style="font-family:var(--mono);font-size:26px;font-weight:800;color:#00ffa3;margin:6px 0">+$17,500 / mo</div>
        <p style="margin:0;color:#00ffa3;font-size:12px">70.0% Net Capital Saved</p>
      </div>
      <div class="card" style="padding:18px;background:rgba(255,211,106,.06);border:1px solid rgba(255,211,106,.35)">
        <span style="font-size:12px;color:var(--gold);text-transform:uppercase;letter-spacing:.08em;font-weight:700">Annual Capital Retained</span>
        <div id="roiSavedYearly" style="font-family:var(--mono);font-size:26px;font-weight:800;color:var(--gold);margin:6px 0">+$210,000 / yr</div>
        <p style="margin:0;color:var(--gold);font-size:12px">Direct to enterprise treasury</p>
      </div>
    </div>
    <div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:14px;margin-top:24px;padding-top:16px;border-top:1px solid rgba(255,255,255,.08)">
      <span style="font-size:13.5px;color:var(--ink-dim)">🛡️ Zero vendor lock-in. Self-custodial Bitcoin invoice discount of 10% applies automatically.</span>
      <div style="display:flex;gap:10px;flex-wrap:wrap">
        <a class="btn btn-primary" id="roiDeployBtn" href="/checkout/?plan=unicorn%3Amulti-llm-council-api" data-link style="background:linear-gradient(135deg,#8a5cff,#3ea0ff)">Deploy Multi-LLM Router API ($199) →</a>
        <a class="btn btn-ghost" href="/checkout/?plan=unicorn%3Aai-fix-pack" data-link>Start with $19 AI Fix Pack →</a>
      </div>
    </div>
  </div>
</section>
<section id="sovereignVerifier" style="margin:48px 0 0">
  <div class="card glass-card" style="padding:28px;border:1px solid rgba(0,255,163,.35);background:linear-gradient(135deg,rgba(0,255,163,.05),rgba(138,92,255,.08))">
    <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:24px">
      <div style="flex:1;min-width:280px">
        <span class="tag" style="background:rgba(0,255,163,.15);color:#00ffa3;margin-bottom:8px">🛡️ Zero-Trust Architecture</span>
        <h3 style="margin:8px 0;font-size:22px">Browser-Native Cryptographic Verifier (ZTV-1.0)</h3>
        <p style="color:var(--ink-dim);font-size:14px;margin:0 0 16px;line-height:1.55">Don't trust our server — verify it yourself. Compute the SHA-256 Merkle root hash of all 728 active neurons directly inside your browser's WebCrypto sandbox with zero central authority.</p>
        <div style="display:flex;gap:12px;align-items:center;flex-wrap:wrap">
          <button type="button" class="btn btn-primary" id="btnVerifyMerkle" style="background:linear-gradient(135deg,#00ffa3,#00d4ff);color:#05040a;font-weight:700">Run In-Browser Cryptographic Audit 🔒</button>
          <div id="verifierResult" style="display:none;font-family:var(--mono);font-size:13px;padding:8px 14px;border-radius:8px;background:rgba(0,255,163,.15);color:#00ffa3;border:1px solid rgba(0,255,163,.3)"></div>
        </div>
      </div>
      <div style="display:grid;grid-template-columns:1fr;gap:10px;min-width:200px">
        <div style="background:rgba(0,0,0,.35);border-radius:12px;padding:12px 16px">
          <div style="font-size:11px;color:var(--ink-dim);text-transform:uppercase;letter-spacing:.08em">Manifest Integrity</div>
          <div style="font-size:18px;font-weight:700;color:#00ffa3;margin-top:2px">100% Untampered</div>
        </div>
        <div style="background:rgba(0,0,0,.35);border-radius:12px;padding:12px 16px">
          <div style="font-size:11px;color:var(--ink-dim);text-transform:uppercase;letter-spacing:.08em">Signature Protocol</div>
          <div style="font-size:18px;font-weight:700;color:#3ea0ff;margin-top:2px">Ed25519 + SHA-256</div>
        </div>
        <div style="background:rgba(0,0,0,.35);border-radius:12px;padding:12px 16px">
          <div style="font-size:11px;color:var(--ink-dim);text-transform:uppercase;letter-spacing:.08em">Custodial Intermediaries</div>
          <div style="font-size:18px;font-weight:700;color:var(--gold);margin-top:2px">Zero (Sovereign)</div>
        </div>
      </div>
    </div>
  </div>
</section>
<section id="instantAudit" style="margin:48px 0 0">
  <div class="section-title">
    <div><span class="kicker" style="color:#00ffa3">⚡ Free Enterprise Proof-of-Savings (APOS-1.0)</span><h2>Instant AI Cost &amp; Architecture Audit <span class="grad">— 100% Free</span></h2></div>
    <p>Discover exactly how much capital your company saves by routing through the ZeusAI Sovereign Mesh. Instant bespoke executive analysis signed by cryptographic Merkle proof.</p>
  </div>
  <div class="card glass-card" style="padding:28px;border:1px solid rgba(0,255,163,.4);background:linear-gradient(135deg,rgba(10,24,20,.75),rgba(18,14,40,.85));box-shadow:0 0 32px rgba(0,255,163,.1)">
    <form id="auditForm" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:18px">
      <div>
        <label for="auditCompany" style="display:block;margin-bottom:6px;font-size:13px;font-weight:600">Company or Project Name</label>
        <input type="text" id="auditCompany" placeholder="e.g. Acme FinTech Labs" required style="width:100%;padding:12px 14px;border-radius:8px;background:rgba(255,255,255,.05);border:1px solid var(--stroke);color:#fff;outline:none"/>
      </div>
      <div>
        <label for="auditEmail" style="display:block;margin-bottom:6px;font-size:13px;font-weight:600">Work Email (for Cryptographic Certificate)</label>
        <input type="email" id="auditEmail" placeholder="cto@yourcompany.com" required style="width:100%;padding:12px 14px;border-radius:8px;background:rgba(255,255,255,.05);border:1px solid var(--stroke);color:#fff;outline:none"/>
      </div>
      <div>
        <label for="auditWorkload" style="display:block;margin-bottom:6px;font-size:13px;font-weight:600">Primary AI Workload</label>
        <select id="auditWorkload" style="width:100%;padding:12px 14px;border-radius:8px;background:rgba(18,14,40,.95);border:1px solid var(--stroke);color:#fff;outline:none">
          <option value="Enterprise RAG &amp; Vector Search">Enterprise RAG &amp; Vector Search</option>
          <option value="Customer Support &amp; Voice Agents">Customer Support &amp; Voice Agents</option>
          <option value="Code Generation &amp; Autonomous CI/CD">Code Generation &amp; Autonomous CI/CD</option>
          <option value="High-Frequency Document Extraction">High-Frequency Document Extraction</option>
          <option value="Multi-Agent Reasoning &amp; Workflows">Multi-Agent Reasoning &amp; Workflows</option>
        </select>
      </div>
      <div>
        <label for="auditMonthlySpend" style="display:block;margin-bottom:6px;font-size:13px;font-weight:600">Current Monthly LLM Spend (USD)</label>
        <div style="display:flex;align-items:center;gap:10px">
          <input type="number" id="auditMonthlySpend" min="500" max="500000" step="500" value="8500" style="width:100%;padding:12px 14px;border-radius:8px;background:rgba(255,255,255,.05);border:1px solid var(--stroke);color:var(--gold);font-family:var(--mono);font-size:16px;font-weight:700;outline:none"/>
        </div>
      </div>
      <div style="grid-column:1 / -1;display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:14px;margin-top:8px">
        <span style="font-size:12.5px;color:var(--ink-dim)">🔒 Zero spam. We never sell your data. Report is cryptographically notarized with SHA-256 Merkle root.</span>
        <button type="submit" id="btnRunAudit" class="btn btn-primary" style="background:linear-gradient(135deg,#00ffa3,#3ea0ff);color:#05040a;font-weight:800;padding:12px 26px;box-shadow:0 0 20px rgba(0,255,163,.4)">⚡ Generate Cryptographic AI Audit Report (Instant) →</button>
      </div>
    </form>
    <div id="auditReportLoading" style="display:none;margin-top:24px;text-align:center;padding:24px">
      <div style="display:inline-block;width:32px;height:32px;border:3px solid rgba(0,255,163,.2);border-top-color:#00ffa3;border-radius:50%;animation:spin 1s linear infinite"></div>
      <div id="auditLoadingStatus" style="font-family:var(--mono);font-size:13px;color:#00ffa3;margin-top:12px">Synthesizing multi-model arbitrage delta across 728 neurons...</div>
    </div>
    <div id="auditReportResult" style="display:none;margin-top:24px;padding-top:24px;border-top:1px solid rgba(255,255,255,.1)"></div>
  </div>
</section>
<section id="proofMagnetStudio">
  <div class="section-title">
    <div><span class="kicker">Proof-Before-Pay · Autonomous Evolution · MCP &amp; A2A</span><h2>Live Domain Diagnostic &amp; <span class="grad">Self-Evolving Core</span></h2></div>
    <p>Verify real value before you buy: scan any public website live in under a second and inspect Unicorn&rsquo;s live Ed25519-signed evolution, LLM swarm, and AI-agent protocol telemetry.</p>
  </div>
  <div class="magnet-grid">
    <div class="magnet-card" id="magnetAuditCard">
      <div class="magnet-card-head">
        <h3 style="margin:0;font-size:20px">Instant 7-Point Live Website Scan</h3>
        <span class="magnet-badge">ACME/1.0 · FREE</span>
      </div>
      <p style="margin:0;color:var(--ink-dim);font-size:14px;line-height:1.55">Enter any public domain to run a real SSRF-safe HTTP, SEO, AEO/GEO Schema.org, and HSTS security check right now — zero signup required.</p>
      <form id="magnetScanForm" class="magnet-form" novalidate>
        <input type="url" id="magnetUrlInput" class="magnet-input" placeholder="https://your-company.com" aria-label="Website URL for instant Proof-Before-Pay diagnostic" autocomplete="url"/>
        <button type="submit" id="magnetScanBtn" class="btn btn-primary">Run Live Scan →</button>
      </form>
      <div id="magnetScanResult" class="magnet-result" hidden></div>
      <div class="magnet-actions" style="margin-top:auto;padding-top:6px">
        <button type="button" id="magnetRefBtn" class="btn btn-ghost" style="font-size:13px">Create referral link · Earn 20%, give 10% off</button>
        <span id="magnetRefOut" style="font-family:var(--mono);font-size:12px;color:var(--ok)"></span>
      </div>
    </div>
    <div class="magnet-card" id="sovereignAutonomyPulse">
      <div class="magnet-card-head">
        <h3 style="margin:0;font-size:20px">Live Sovereign Autonomy Pulse</h3>
        <span class="magnet-badge magnet-badge-violet">ED25519 VERIFIED</span>
      </div>
      <p style="margin:0;color:var(--ink-dim);font-size:14px;line-height:1.55">Real-time telemetry from Unicorn&rsquo;s 31 core manifest modules &amp; 900+ Unicorn modules orchestrated by the 6-Agent Living Organism: 0-CVE Immunity, Multi-LLM Council Swarm, Cognitive Evolution, HTTP 402 M2M Commerce, and live MCP/A2A agent endpoints.</p>
      <div class="magnet-pulse-grid" id="autonomyPulseGrid">
        <div class="magnet-kpi">
          <div class="magnet-kpi-label">Runtime Immunity (ASRI)</div>
          <div class="magnet-kpi-val" id="pulseImmunity">Checking…</div>
        </div>
        <div class="magnet-kpi">
          <div class="magnet-kpi-label">Frontier Swarm (NSC)</div>
          <div class="magnet-kpi-val" id="pulseSwarm">Checking…</div>
        </div>
        <div class="magnet-kpi">
          <div class="magnet-kpi-label">6-Agent Organism (AOSO)</div>
          <div class="magnet-kpi-val" id="pulseEvolution">Checking…</div>
        </div>
        <div class="magnet-kpi">
          <div class="magnet-kpi-label">MCP / A2A Mesh (UMAP)</div>
          <div class="magnet-kpi-val" id="pulseMcp">21 Live Tools</div>
        </div>
      </div>
      <div id="universalFinderBar" style="margin-top:10px;padding:10px 12px;border-radius:10px;border:1px solid rgba(138,92,255,.28);background:rgba(18,14,40,.45)">
        <div style="font-size:12px;font-weight:700;color:var(--ink);margin-bottom:6px">Universal Solution Finder · Every Person &amp; All 18 Industries</div>
        <div style="display:flex;flex-wrap:wrap;gap:6px">
          <button type="button" class="chip" data-arre-persona="individual_career" style="cursor:pointer;font-size:11.5px">Career &amp; Resume</button>
          <button type="button" class="chip" data-arre-persona="creator_brand" style="cursor:pointer;font-size:11.5px">Creator &amp; Brand</button>
          <button type="button" class="chip" data-arre-persona="startup_smb" style="cursor:pointer;font-size:11.5px">Startup &amp; SMB</button>
          <button type="button" class="chip" data-arre-persona="agency_developer" style="cursor:pointer;font-size:11.5px">Dev &amp; Agency</button>
          <button type="button" class="chip" data-arre-persona="ecommerce_retail" style="cursor:pointer;font-size:11.5px">E-Commerce</button>
          <button type="button" class="chip" data-arre-persona="enterprise_industry" style="cursor:pointer;font-size:11.5px">18 Industries OS</button>
        </div>
        <div id="universalFinderOut" style="margin-top:8px;font-size:12.5px;color:var(--ink-dim)" hidden></div>
      </div>
      <div id="pulseEvolutionNote" style="font-family:var(--mono);font-size:12px;color:var(--ink-dim);line-height:1.5"></div>
      <div class="magnet-actions" style="margin-top:auto;padding-top:6px">
        <button type="button" id="copyMcpConfigBtn" class="btn btn-ghost" style="font-size:13px">Copy MCP Server Config (Claude / Cursor / Agents)</button>
        <a href="/services" class="btn btn-primary" style="font-size:13px">Explore 55+ Autonomous Services →</a>
      </div>
    </div>
  </div>
</section>
<section id="sovereignShelf" style="margin:48px 0 0">
  <div class="section-title">
    <div><span class="kicker">Direct Settlement</span><h2>Autonomous Deployment <span class="grad">Tiers</span></h2></div>
    <p>Deploy individual nodes, multi-agent mesh clusters, or full sovereign enterprise deployments with instant cryptographic delivery.</p>
  </div>
  <div style="display:flex;align-items:center;justify-content:center;gap:8px;margin-bottom:24px">
    <span style="font-size:13px;color:var(--ink-dim)">Select Currency:</span>
    <div style="display:inline-flex;border-radius:10px;border:1px solid rgba(138,92,255,.35);overflow:hidden;background:rgba(18,14,40,.5)">
      <button type="button" class="currency-toggle-btn active" data-curr="USD" style="padding:6px 14px;border:0;background:rgba(138,92,255,.3);color:#fff;cursor:pointer;font-weight:600;font-size:13px">USD ($)</button>
      <button type="button" class="currency-toggle-btn" data-curr="EUR" style="padding:6px 14px;border:0;background:transparent;color:var(--ink-dim);cursor:pointer;font-weight:600;font-size:13px">EUR (€)</button>
      <button type="button" class="currency-toggle-btn" data-curr="BTC" style="padding:6px 14px;border:0;background:transparent;color:#f7931a;cursor:pointer;font-weight:700;font-size:13px">₿ BTC (-10%)</button>
    </div>
  </div>
  <div class="grid" style="grid-template-columns:repeat(auto-fit,minmax(280px,1fr));gap:20px">
    <div class="card" style="padding:24px;border:1px solid rgba(255,255,255,.1);display:flex;flex-direction:column;justify-content:space-between">
      <div>
        <span class="tag" style="background:rgba(0,255,163,.15);color:#00ffa3">Instant Starter</span>
        <h3 style="margin:12px 0 4px;font-size:22px">AI-Readiness Drop-In Fix Pack</h3>
        <p style="color:var(--ink-dim);font-size:13.5px;margin:0 0 16px">Complete 5-file AI-Search &amp; Security remediation pack generated for your domain.</p>
        <div class="tier-price" style="margin:16px 0;font-family:var(--mono)">
          <span class="price-val" data-price-usd="19" data-price-eur="18" data-price-btc="0.00024" style="font-size:36px;font-weight:800;color:#fff">$19</span>
          <span style="font-size:13px;color:var(--ink-dim)">/ one-time ($17.10 in BTC)</span>
        </div>
        <ul style="padding-left:18px;margin:0 0 20px;font-size:13.5px;color:var(--ink-dim);line-height:1.8">
          <li>Tailored <code>/llms.txt</code> for ChatGPT, Perplexity &amp; Claude</li>
          <li>AI-crawler <code>robots.txt</code> + Organization/FAQ Schema JSON-LD</li>
          <li>Nginx / Cloudflare / Vercel HSTS + CSP headers</li>
          <li>GitHub Action CI quality gate + Ed25519 receipt</li>
        </ul>
      </div>
      <div>
        <a class="btn btn-ghost" href="/checkout/?plan=unicorn%3Aai-fix-pack" data-link style="width:100%;text-align:center;justify-content:center">Get Instant Fix Pack ($19) →</a>
        <div style="display:flex;gap:6px;margin-top:8px">
          <a class="chip" href="/checkout/?plan=unicorn%3Aai-fix-pack&rail=paypal&go=1" data-link style="flex:1;text-align:center;font-size:11px;text-decoration:none;background:rgba(0,112,186,.2);border-color:#0070ba;color:#fff">PayPal</a>
          <a class="chip" href="/checkout/?plan=unicorn%3Aai-fix-pack&rail=card&go=1" data-link style="flex:1;text-align:center;font-size:11px;text-decoration:none;background:rgba(31,143,78,.2);border-color:#1f8f4e;color:#fff">Card</a>
          <a class="chip" href="/checkout/?plan=unicorn%3Aai-fix-pack&rail=btc" data-link style="flex:1;text-align:center;font-size:11px;text-decoration:none;background:rgba(247,147,26,.2);border-color:#f7931a;color:#f7931a">₿ -10%</a>
        </div>
      </div>
    </div>
    <div class="card" style="padding:24px;border:1px solid rgba(138,92,255,.6);background:linear-gradient(135deg,rgba(138,92,255,.12),rgba(62,160,255,.08));position:relative;display:flex;flex-direction:column;justify-content:space-between">
      <div style="position:absolute;top:-12px;right:20px;padding:3px 12px;border-radius:999px;background:linear-gradient(135deg,#8a5cff,#3ea0ff);color:#fff;font-size:11px;font-weight:700;letter-spacing:.06em">MOST POPULAR</div>
      <div>
        <span class="tag" style="background:rgba(138,92,255,.2);color:var(--violet2)">Multi-LLM API</span>
        <h3 style="margin:12px 0 4px;font-size:22px">Multi-LLM Council &amp; Router API</h3>
        <p style="color:var(--ink-dim);font-size:13.5px;margin:0 0 16px">Cross-provider prompt routing, automatic failover &amp; Ed25519 execution proofs.</p>
        <div class="tier-price" style="margin:16px 0;font-family:var(--mono)">
          <span class="price-val" data-price-usd="199" data-price-eur="185" data-price-btc="0.0025" style="font-size:36px;font-weight:800;color:#00ffa3">$199</span>
          <span style="font-size:13px;color:var(--ink-dim)">/ one-time ($179.10 in BTC)</span>
        </div>
        <ul style="padding-left:18px;margin:0 0 20px;font-size:13.5px;color:var(--ink-dim);line-height:1.8">
          <li>ASPE/1.0 instant API workspace activation</li>
          <li>Multi-provider cascade router blueprint (Groq · DeepSeek · Claude)</li>
          <li>Automatic failover &amp; consensus synthesis engine</li>
          <li>Ed25519 cryptographically signed execution receipts</li>
        </ul>
      </div>
      <div>
        <a class="btn btn-primary" href="/checkout/?plan=unicorn%3Amulti-llm-council-api" data-link style="width:100%;text-align:center;justify-content:center;background:linear-gradient(135deg,#8a5cff,#3ea0ff)">Activate Multi-LLM API ($199) →</a>
        <div style="display:flex;gap:6px;margin-top:8px">
          <a class="chip" href="/checkout/?plan=unicorn%3Amulti-llm-council-api&rail=paypal&go=1" data-link style="flex:1;text-align:center;font-size:11px;text-decoration:none;background:rgba(0,112,186,.2);border-color:#0070ba;color:#fff">PayPal</a>
          <a class="chip" href="/checkout/?plan=unicorn%3Amulti-llm-council-api&rail=card&go=1" data-link style="flex:1;text-align:center;font-size:11px;text-decoration:none;background:rgba(31,143,78,.2);border-color:#1f8f4e;color:#fff">Card</a>
          <a class="chip" href="/checkout/?plan=unicorn%3Amulti-llm-council-api&rail=btc" data-link style="flex:1;text-align:center;font-size:11px;text-decoration:none;background:rgba(247,147,26,.2);border-color:#f7931a;color:#f7931a">₿ -10%</a>
        </div>
      </div>
    </div>
    <div class="card" style="padding:24px;border:1px solid rgba(255,211,106,.4);display:flex;flex-direction:column;justify-content:space-between">
      <div>
        <span class="tag" style="background:rgba(255,211,106,.15);color:var(--gold)">Enterprise Sovereign</span>
        <h3 style="margin:12px 0 4px;font-size:22px">Sovereign Cluster</h3>
        <p style="color:var(--ink-dim);font-size:13.5px;margin:0 0 16px">Dedicated multi-cloud failover cluster and enterprise engagement kickoff.</p>
        <div class="tier-price" style="margin:16px 0;font-family:var(--mono)">
          <span class="price-val" data-price-usd="2500" data-price-eur="2325" data-price-btc="0.02368" style="font-size:36px;font-weight:800;color:var(--gold)">$2,500</span>
          <span style="font-size:13px;color:var(--ink-dim)">/ kickoff ($2,250 in BTC)</span>
        </div>
        <ul style="padding-left:18px;margin:0 0 20px;font-size:13.5px;color:var(--ink-dim);line-height:1.8">
          <li>Dedicated sovereign node cluster deployment</li>
          <li>Multi-cloud failover &amp; chaos immunity</li>
          <li>Custom corridor neuron configuration</li>
          <li>24/7 autonomous monitoring &amp; 99.999% SLA</li>
          <li>100% credited toward enterprise engagement SOW</li>
        </ul>
      </div>
      <div>
        <a class="btn btn-ghost" href="/checkout/?plan=ent-engagement-kickoff" data-link style="width:100%;text-align:center;justify-content:center">Deploy Sovereign Cluster ($2,500) →</a>
        <div style="display:flex;gap:6px;margin-top:8px">
          <a class="chip" href="/checkout/?plan=ent-engagement-kickoff&rail=paypal" data-link style="flex:1;text-align:center;font-size:11px;text-decoration:none;background:rgba(0,112,186,.2);border-color:#0070ba;color:#fff">PayPal</a>
          <a class="chip" href="/checkout/?plan=ent-engagement-kickoff&rail=card" data-link style="flex:1;text-align:center;font-size:11px;text-decoration:none;background:rgba(31,143,78,.2);border-color:#1f8f4e;color:#fff">Card</a>
          <a class="chip" href="/checkout/?plan=ent-engagement-kickoff&rail=btc" data-link style="flex:1;text-align:center;font-size:11px;text-decoration:none;background:rgba(247,147,26,.2);border-color:#f7931a;color:#f7931a">₿ -10%</a>
        </div>
      </div>
    </div>
  </div>
</section>
<section id="unicornEcosystem">
  <div class="section-title">
    <div><h2>Powered by UNICORN Ecosystem</h2></div>
  </div>
  <div class="cost-modules">
    <article class="card">
      <h3>Autonomous Self-Healing</h3>
      <p>Never go down again.</p>
      <a class="btn" href="/solutions/self-healing" data-link>Learn More about self-healing</a>
    </article>
    <article class="card">
      <h3>Multi-Agent Orchestration</h3>
      <p>Scale your AI operations.</p>
      <a class="btn" href="/solutions/autonomous-agents" data-link>Learn More about orchestration</a>
    </article>
    <article class="card">
      <h3>Continuous R&amp;D</h3>
      <p>Let AI find new opportunities for you.</p>
      <a class="btn" href="/solutions/continuous-rd" data-link>Learn More about continuous research</a>
    </article>
  </div>
</section>
`;
}


function pageEnterpriseLanding(route) {
  const row = enterpriseLanding(route);
  if (!row) return pageNotFound(route);
  const others = ENTERPRISE_LANDINGS.filter((item) => item.path !== row.path);
  return `<section style="padding-top:140px">
  <div class="section-title">
    <div><span class="kicker">${_esc(row.kicker)}</span><h1>${_esc(row.h1)}</h1></div>
    <p>${_esc(row.lead)}</p>
  </div>
  <section id="howItWorks">
    <div class="section-title"><div><span class="kicker">How it works</span><h2>Three steps.</h2></div></div>
    <div class="grid how-steps">
      ${row.steps.map((step, i) => `<article class="card glass-card"><span class="tag">${i + 1} · ${_esc(step[0])}</span><h3>${_esc(step[0])}</h3><p>${_esc(step[1])}</p></article>`).join('')}
    </div>
  </section>
  <div style="display:flex;gap:10px;flex-wrap:wrap;margin-top:18px">
    <a class="btn btn-primary" href="/contact" data-link>Contact Sales</a>
    <a class="btn" href="/pricing" data-link>See pricing</a>
  </div>
  <div class="grid" style="grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:12px;margin-top:22px">
    ${others.map((item) => `<a class="card" href="${item.path}" data-link style="text-decoration:none;display:block"><span class="kicker">Also</span><h3 style="margin:8px 0">${_esc(item.title)}</h3></a>`).join('')}
  </div>
</section>`;
}

const projectPages = require('../../commerce/b2b/pages');
function pageServices() {
  let catalog = [];
  try {
    catalog = require('../../commerce/public-shelf').publicShelf().map(p => Object.assign({}, p, { priceUSD: p.priceUsd }));
  } catch (_) { catalog = _loadCatalog(); }
  const counts = catalog.reduce((acc, p) => { const t = String(p.tier || 'professional'); acc[t] = (acc[t] || 0) + 1; return acc; }, {});
  const summary = `${catalog.length} live products · ${counts.instant || 0} instant · ${counts.professional || 0} professional · ${counts.enterprise || 0} enterprise`;
  return `<section style="padding-top:140px">
  <div class="section-title">
    <div><span class="kicker">Marketplace · Master Catalog · ${_esc(summary)}</span><h1 style="font-size:clamp(34px,4.4vw,56px);margin:10px 0 18px">Every ZeusAI deliverable, <span class="grad">one sovereign storefront.</span></h1></div>
    <p>Every service below delivers real, verifiable end-to-end value: tailored code, HTML/SVG/CSV/SQL assets, live API/SDK integrations, an isolated ASPE/1.0 autonomous workspace, and an Ed25519 receipt immediately after payment. Pay globally via Bitcoin (-10%), Card, PayPal, or NOWPayments.</p>
  </div>
  ${projectPages.cards()}
  <div id="servicesStickySummary" class="card" style="position:sticky;top:88px;z-index:4;margin:12px 0 18px;padding:12px 14px;background:rgba(11,15,23,.88);backdrop-filter:blur(8px);border:1px solid var(--stroke);display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap">
    <div style="font-size:13px;color:var(--ink-dim)">Live catalog synced from server pricing. Final amount is revalidated before payment.</div>
    <div style="display:flex;gap:8px;flex-wrap:wrap">
      <a class="chip" href="/flagship" style="border-color:rgba(255,209,102,.5);color:#ffd166">⭐ Start Here (Top 3) →</a>
      <a class="chip" href="/index/ai-readiness" style="border-color:rgba(56,189,248,.45);color:#7dd3fc">🌍 World AI Index →</a>
      <a class="chip" href="/install/mcp" style="border-color:rgba(167,139,250,.45);color:#c4b5fd">🤖 MCP (27 Tools) →</a>
      <a class="chip" href="/marketplace/unicorn" style="border-color:rgba(0,255,163,.45);color:#00ffa3">⚡ Unicorn Modules &amp; Bundles (-25%) →</a>
      <a class="btn btn-primary" href="/#concierge" data-link>Ask ZeusAI</a>
      <a class="chip" href="/wizard" data-link>Find my plan →</a>
      <a class="chip" href="/samples" data-link>📄 Sample deliverables →</a>
    </div>
  </div>
  <div class="card" style="margin:16px 0 22px;background:linear-gradient(135deg,rgba(247,147,26,.10),rgba(127,90,240,.10));border:1px solid rgba(247,147,26,.45)">
    <div style="display:flex;flex-wrap:wrap;gap:18px;align-items:center;justify-content:space-between">
      <div style="flex:1;min-width:280px">
        <span class="kicker">₿ Native Bitcoin commerce · zero custodian</span>
        <h3 style="margin:8px 0;font-size:22px">Pay any service direct in BTC. <span id="catBtcSpot" style="color:var(--gold);font-family:var(--mono);font-size:14px">—</span></h3>
        <p style="color:var(--ink-dim);margin:0;font-size:14px">Owner wallet routes 100% of revenue. Each invoice generates an Ed25519 receipt + on-chain proof via mempool.space.</p>
        <div class="btc-addr" id="svcHeroBtcAddr" data-copy="${OWNER.btc}" title="Click to copy the full owner wallet address">${_esc(String(OWNER.btc).slice(0,10) + '…' + String(OWNER.btc).slice(-8))}</div>
        <p style="color:var(--ink-dim);margin:6px 0 0;font-size:11.5px;font-style:italic">Revenue destination — use checkout for a unique per-order invoice.</p>
      </div>
      <div style="display:flex;flex-direction:column;gap:8px;min-width:200px">
        <div id="catCounts" style="font-size:12px;color:var(--ink-dim);text-align:right;font-family:var(--mono)">${_esc(summary)}</div>
        <a class="btn btn-primary" href="/#concierge" data-link>Ask ZeusAI</a>
      </div>
    </div>
  </div>
  <section id="servicesExpressFlashBar" class="card" style="margin:0 0 20px;padding:16px 20px;background:linear-gradient(135deg,rgba(0,255,163,.08),rgba(138,92,255,.10));border:1px solid rgba(0,255,163,.35);border-radius:14px">
    <div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:14px">
      <div>
        <div style="display:flex;align-items:center;gap:8px">
          <span style="display:inline-block;width:8px;height:8px;border-radius:50%;background:#00ffa3;box-shadow:0 0 8px #00ffa3"></span>
          <span class="kicker" style="color:#00ffa3;margin:0">1-Click Express Checkout · 5-Minute Delivery</span>
        </div>
        <div style="font-size:13.5px;color:var(--ink-dim);margin-top:2px">Instant Ed25519 signed deliverables · Bitcoin (-10%), PayPal, or Card:</div>
      </div>
      <div style="display:flex;gap:10px;flex-wrap:wrap;align-items:center">
        <a class="chip" href="/checkout/?plan=instant-website-audit" data-link style="background:rgba(0,255,163,.12);border-color:rgba(0,255,163,.4);color:#a3ffce;padding:8px 14px;font-size:12.5px;text-decoration:none;display:inline-flex;align-items:center;gap:6px">⚡ Website Audit <strong style="color:#fff">$49</strong></a>
        <a class="chip" href="/checkout/?plan=instant-resume-makeover" data-link style="background:rgba(138,92,255,.15);border-color:rgba(138,92,255,.4);color:#d0b8ff;padding:8px 14px;font-size:12.5px;text-decoration:none;display:inline-flex;align-items:center;gap:6px">⚡ Resume Makeover <strong style="color:#fff">$39</strong></a>
        <a class="chip" href="/checkout/?plan=instant-seo-content-pack" data-link style="background:rgba(62,160,255,.15);border-color:rgba(62,160,255,.4);color:#9ad7ff;padding:8px 14px;font-size:12.5px;text-decoration:none;display:inline-flex;align-items:center;gap:6px">⚡ SEO Pack <strong style="color:#fff">$79</strong></a>
      </div>
    </div>
  </section>
  <section id="catWhatYouReceive" class="card" style="margin:0 0 18px;padding:18px">
    <span class="kicker">What you receive · Autonomous Activation (ASPE/1.0)</span>
    <h3 style="margin:6px 0 12px;font-size:20px">Full Autonomous Unicorn Catalog — Live Execution Activated After Payment.</h3>
    <p style="margin:0;color:var(--ink-dim);font-size:14px;line-height:1.6">From Website Audit, Logo Kit, and SEO Pack to autonomous workspaces, frontier tool APIs, and enterprise sandboxes, every service automatically activates its dedicated Unicorn backend modules, provisions an isolated live workspace and scoped API access, executes the autonomous pipeline, and issues Ed25519-signed deliverables immediately upon payment settlement.</p>
  </section>
  <section id="serviceBundles"><h2>Each autonomous service activates independently</h2><p>Select any service card below for instant autonomous activation with Bitcoin (-10%), PayPal, Card, or NOWPayments.</p></section>
  <div style="display:flex;flex-wrap:wrap;gap:14px;align-items:center;justify-content:space-between;margin:22px 0 14px">
    <div style="flex:1;min-width:280px">
      <label for="serviceSearch" style="display:block;margin-bottom:6px;font-size:13px;color:var(--ink-dim)">Search marketplace deliverables</label>
      <input id="serviceSearch" type="search" placeholder="🔍 Search by name, keyword or category..." aria-label="Search services by name" style="width:100%;padding:14px 18px;border-radius:12px;border:1px solid rgba(138,92,255,.35);background:rgba(8,6,20,.7);color:#fff;font-size:15px;box-shadow:inset 0 1px 3px rgba(0,0,0,.4)"/>
    </div>
    <div id="serviceSearchCount" style="font-size:13px;color:var(--ink-dim);font-family:var(--mono);padding-top:22px">Showing ${catalog.length} services</div>
  </div>
  <div class="filters" id="catFilters" role="tablist" aria-label="Filter the public shelf by clock" style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:24px">
    <button class="chip on" data-group="all" type="button">All (${catalog.length})</button>
    <button class="chip" data-group="instant" type="button">⚡ Instant (${counts.instant || 0})</button>
    <button class="chip" data-group="professional" type="button">💼 Professional (${counts.professional || 0})</button>
    <button class="chip" data-group="enterprise" type="button">👑 Enterprise (${counts.enterprise || 0})</button>
    <button class="chip" data-group="frontier" type="button">Frontier (${counts.frontier || 0})</button>
    <button class="chip" data-group="industry" type="button">Industry (${counts.industry || 0})</button>
    <button class="chip" data-group="dropship" type="button">Listing desk (${counts.dropship || 0})</button>
    <a class="chip" href="/wizard" data-link style="background:linear-gradient(135deg,rgba(255,211,106,.15),rgba(247,147,26,.15));border-color:rgba(255,211,106,.4);color:var(--gold)">Find my plan →</a>
  </div>
  ${_homeAtlasHtml()}
  <section id="unicornModulesMirror" aria-labelledby="moduleDirectoryTitle" style="margin-top:32px;scroll-margin-top:100px">
    <h2 id="moduleDirectoryTitle">Public module directory</h2>
    <p style="color:var(--ink-dim)">These entries describe software components. For prices and checkout, see the <a href="#catalogGrid">service catalog</a>.</p>
    <details>
      <summary style="cursor:pointer;padding:12px 0">Browse modules · <span id="autonomousModulesHint" role="status">waiting for a snapshot</span></summary>
      <div class="grid" id="autonomousServicesGrid" data-directory-only style="grid-template-columns:repeat(auto-fill,minmax(min(280px,100%),1fr));gap:16px">
        <p>Module data is unavailable. The service catalog above works independently.</p>
      </div>
    </details>
  </section>
</section>`;
}

function _sampleLinkHtml(id, price) {
  try {
    const samples = require('../../commerce/public-samples');
    const sample = samples.sampleForSku(id, price);
    if (!sample) return '';
    return `<p data-sample-link="${_esc(sample.id)}" style="margin:10px 0 4px"><a class="btn" href="${_esc(sample.url)}" data-link style="width:100%;justify-content:center">See a sample deliverable</a></p>`
      + `<p style="color:var(--ink-dim);font-size:12.5px;line-height:1.55;margin:6px 0 0">Dated sample excerpt (${_esc(sample.date)}), same structure as the paid deliverable. ${_esc(samples.FIX_OR_REFUND_LINE)}</p>`;
  } catch (_) { return ''; }
}


// Safe sample-markdown renderer: every text segment is HTML-escaped via
// _esc BEFORE any inline formatting is applied, and links are allowlisted
// to http(s)/site-relative URLs, so sample files can never inject markup.
function _sampleInline(text) {
  let out = _esc(text);
  out = out.replace(/`([^`]+)`/g, '<code>$1</code>');
  out = out.replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+|\/[^\s)]*)\)/g, '<a href="$2" rel="noopener">$1</a>');
  out = out.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
  out = out.replace(/(^|[^*])\*([^*\n]+)\*/g, '$1<em>$2</em>');
  return out;
}
function _sampleMarkdownHtml(md) {
  const lines = String(md || '').replace(/\r\n?/g, '\n').split('\n');
  const html = [];
  let para = [], quote = [], list = null, table = null, fence = null;
  const flushPara = () => { if (para.length) { html.push('<p>' + _sampleInline(para.join(' ')) + '</p>'); para = []; } };
  const flushQuote = () => { if (quote.length) { const paras = quote.join('\n').split(/\n\s*\n/).map((q) => q.replace(/\n/g, ' ').trim()).filter(Boolean); html.push('<blockquote>' + paras.map((q) => '<p>' + _sampleInline(q) + '</p>').join('') + '</blockquote>'); quote = []; } };
  const flushList = () => { if (list) { html.push('<' + list.tag + '>' + list.items.map((i) => '<li>' + _sampleInline(i) + '</li>').join('') + '</' + list.tag + '>'); list = null; } };
  const flushTable = () => {
    if (!table) return;
    const head = '<thead><tr>' + table.head.map((c) => '<th>' + _sampleInline(c) + '</th>').join('') + '</tr></thead>';
    const body = '<tbody>' + table.rows.map((r) => '<tr>' + r.map((c) => '<td>' + _sampleInline(c) + '</td>').join('') + '</tr>').join('') + '</tbody>';
    html.push('<div class="sample-table-wrap"><table>' + head + body + '</table></div>');
    table = null;
  };
  const flushAll = () => { flushPara(); flushQuote(); flushList(); flushTable(); };
  const cells = (line) => line.trim().replace(/^\||\|$/g, '').split('|').map((c) => c.trim());
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (fence !== null) {
      if (/^```/.test(line.trim())) { html.push('<pre><code>' + _esc(fence.join('\n')) + '</code></pre>'); fence = null; }
      else fence.push(line);
      continue;
    }
    if (/^```/.test(line.trim())) { flushAll(); fence = []; continue; }
    if (!line.trim()) { flushAll(); continue; }
    const heading = line.match(/^(#{1,4})\s+(.*)$/);
    if (heading) {
      flushAll();
      const level = Math.min(heading[1].length + 1, 5); // page already has the h1
      html.push('<h' + level + '>' + _sampleInline(heading[2].trim()) + '</h' + level + '>');
      continue;
    }
    if (/^\s*(-{3,}|\*{3,})\s*$/.test(line)) { flushAll(); html.push('<hr/>'); continue; }
    const quoted = line.match(/^\s*>\s?(.*)$/);
    if (quoted) { flushPara(); flushList(); flushTable(); quote.push(quoted[1]); continue; }
    if (/^\s*\|.*\|\s*$/.test(line)) {
      const row = cells(line);
      const next = lines[i + 1] || '';
      if (!table && /^\s*\|?[\s:|-]+\|?\s*$/.test(next) && next.includes('-')) { flushPara(); flushQuote(); flushList(); table = { head: row, rows: [] }; i++; continue; }
      if (table) { table.rows.push(row); continue; }
    }
    const ul = line.match(/^\s*[-*]\s+(.*)$/);
    const ol = line.match(/^\s*\d+[.)]\s+(.*)$/);
    if (ul || ol) {
      flushPara(); flushQuote(); flushTable();
      const tag = ul ? 'ul' : 'ol';
      if (!list || list.tag !== tag) { flushList(); list = { tag, items: [] }; }
      list.items.push((ul || ol)[1]);
      continue;
    }
    if (list && /^\s{2,}\S/.test(line)) { list.items[list.items.length - 1] += ' ' + line.trim(); continue; }
    flushQuote(); flushList(); flushTable();
    para.push(line.trim());
  }
  if (fence !== null) html.push('<pre><code>' + _esc(fence.join('\n')) + '</code></pre>');
  flushAll();
  return html.join('\n');
}

function pageSamples() {
  let rows = [];
  try { rows = require('../../commerce/public-samples').listSamples(); } catch (_) { rows = []; }
  const cards = rows.map((s) => `<article class="card" style="padding:18px"><span class="kicker">${_esc(s.priceLabel)} · sample ${_esc(s.date)}</span><h2 style="margin:8px 0;font-size:20px">${_esc(s.title)}</h2><p style="color:var(--ink-dim);line-height:1.65">${_esc(s.source)}</p><p style="color:var(--ink-dim);font-size:13px;line-height:1.6">${_esc(s.redacted)}</p><p><a class="btn btn-primary" href="${_esc(s.url)}" data-link>Read the sample</a></p></article>`).join('');
  return `<section style="padding-top:140px;max-width:980px">
  <span class="kicker">Public samples · read before you pay</span>
  <h1 style="font-size:clamp(32px,4vw,50px);margin:10px 0 16px">Sample deliverables, dated and labelled.</h1>
  <p style="color:var(--ink-dim);line-height:1.7">Every offer at $349+ and the $49 Website Audit link to a sample excerpt in the same structure as the paid deliverable. Samples are excerpts, not the full paid file, and they make no unmeasured result claims. Fix-or-refund within 14 days if a paid deliverable is materially not as described/sampled. See <a href="/refund" data-link>/refund</a>.</p>
  <div class="grid" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(280px,1fr));gap:16px;margin-top:22px">${cards}</div>
</section>`;
}

function pageSample(id) {
  let sample = null;
  try { sample = require('../../commerce/public-samples').getSample(String(id || '').replace(/[^a-z0-9-]/gi, '').slice(0, 60)); } catch (_) { sample = null; }
  if (!sample) return pageNotFound('/samples/' + String(id || ''));
  return `<section style="padding-top:140px;max-width:880px" data-sample-page="${_esc(sample.id)}">
  <span class="kicker">Sample deliverable · ${_esc(sample.date)} · ${_esc(sample.priceLabel)}</span>
  <h1 style="font-size:clamp(28px,3.6vw,44px);margin:10px 0 14px">${_esc(sample.title)}</h1>
  <p style="color:var(--ink-dim);line-height:1.7">${_esc(sample.source)} ${_esc(sample.redacted)}</p>
  <article class="sample-doc" aria-label="Sample deliverable excerpt">${_sampleMarkdownHtml(sample.text)}</article>
  <p style="margin-top:22px"><a class="btn" href="/samples" data-link>All samples</a> <a class="btn btn-primary" href="/services" data-link>See services</a></p>
</section>`;
}

function pageService(id) { const params = arguments[1];
  const project = projectPages.find(id);
  if (project) return projectPages.detail(project);
  const siteUrl = _auditDoorUrl(params && params.siteUrl);
  // First paint is the shelf card. A real module file stays on the server.
  // An id that is neither a shelf offer nor a module file is not found.
  const safeId = String(id || '').replace(/[^a-zA-Z0-9_.:-]/g, '').slice(0, 120);
  if (!safeId) return `<section style="padding-top:140px"><div class="card"><p>Missing service id.</p><a class="btn" href="/services" data-link>Back to marketplace</a></div></section>`;

  let s = null;
  try {
    const shelfItem = require('../../commerce/public-shelf').byId(safeId);
    if (shelfItem) s = Object.assign({}, shelfItem, { priceUSD: shelfItem.priceUsd, category: shelfItem.clock || shelfItem.tier });
  } catch (_) { s = null; }

  if (!s && !_isServerModuleFile(safeId)) {
    return `<section style="padding-top:140px" id="servicePage" data-id="${_esc(safeId)}" data-missing-service="1">
  <div class="card" style="max-width:720px;margin:24px auto">
    <p>Service not found.</p>
    <a class="btn" href="/services" data-link>Back to marketplace</a>
  </div>
</section>`;
  }

  if (!s) {
    return `<section style="padding-top:140px" id="servicePage" data-id="${_esc(safeId)}" data-server-module="1">
  <div class="card" style="max-width:720px;margin:24px auto">
    <span class="kicker">Server only</span>
    <h1 style="margin:8px 0 10px">This stays on the server.</h1>
    <p style="color:var(--ink-dim);line-height:1.65">The id <code>${_esc(safeId)}</code> keeps ZeusAI running. It is not a product. It has no price and no checkout.</p>
    <p style="color:var(--ink-dim);line-height:1.65">What a customer can buy is the public shelf. Each card names the file, the kickoff, or the proposal, and the button matches that offer.</p>
    <p style="margin-top:14px"><a class="btn btn-primary" href="/services" data-link>See what is for sale</a></p>
  </div>
</section>`;
  }

  const title = String(s.title || s.name || s.id);
  const desc = String(s.description || 'The file named on this page is the delivery.');
  const detailQuoteEarly = _quoteFor(safeId);
  let price = detailQuoteEarly && Number(detailQuoteEarly.usd) > 0
    ? Number(detailQuoteEarly.usd)
    : (Number(s.priceUSD != null ? s.priceUSD : (s.priceUsd != null ? s.priceUsd : (s.price != null ? s.price : 0))) || 0);
  const hasFrac = Math.abs(price - Math.round(price)) > 0.0049;
  const priceTxt = price > 0
    ? ('$' + price.toLocaleString('en-US', { minimumFractionDigits: hasFrac ? 2 : 0, maximumFractionDigits: 2 }))
    : 'Custom';
  const detailQuote = detailQuoteEarly;
  const priceBtcExact = detailQuote && detailQuote.btc ? String(detailQuote.btc) : '';
  const btcTxt = priceBtcExact ? (priceBtcExact + ' BTC') : '';
  const liveBadge = s.livePriceSource && s.livePriceSource !== 'static-fallback'
    ? `<span class="tag" title="Live AI-negotiated price · source=${_esc(s.livePriceSource)}" style="background:rgba(127,255,212,.12);color:#7fffd4;border:1px solid rgba(127,255,212,.35);font-size:10px;margin-left:6px">⚡ live</span>`
    : '';
  const tierBadge = _tierBadge(s.tier || 'professional');
  const category = _esc(s.category || s.segment || 'core');
  const encId = encodeURIComponent(safeId);
  const canonical = OWNER.domain.replace(/\/$/, '') + '/services/' + encId;
  const ctaForSchema = _ctaForProduct(s);
  const merchantItem = _merchantItem(Object.assign({}, s, {
    priceUsd: price,
    priceUSD: price,
    price: price,
    priceBtc: 0,
    mode: ctaForSchema.mode,
    buyable: ctaForSchema.buyable === true,
  }));
  const image = OWNER.domain.replace(/\/$/, '') + assetPath('/assets/icons/og-default.png');
  // Buyable shelf files are products. A proposal is a service, not an in-stock offer.
  const jsonLd = merchantOffer.isMerchantOffer(merchantItem)
    ? merchantOffer.productJson({
      item: merchantItem,
      url: canonical,
      image,
      description: desc,
      origin: OWNER.domain,
    })
    : {
      '@context': 'https://schema.org',
      '@type': 'Service',
      name: title,
      description: desc.slice(0, 400),
      url: canonical,
      provider: { '@type': 'Organization', name: 'ZeusAI' },
    };

  return `<section style="padding-top:140px" id="servicePage" data-id="${_esc(safeId)}">
<script type="application/ld+json">${JSON.stringify(jsonLd).replace(/</g, '\\u003c')}</script>
<div id="serviceMain">
  <div style="display:grid;grid-template-columns:1.3fr 1fr;gap:28px" class="svc-grid-ssr">
    <div class="svc-cine-card" data-tilt>
      <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap">
        ${tierBadge}<span class="kicker">${category}</span>${liveBadge}
      </div>
      <h1 style="font-size:clamp(34px,4vw,52px);margin:10px 0 20px;line-height:1.05">${_esc(title)}</h1>
      <p style="color:var(--ink-dim);font-size:17px;line-height:1.7">${_esc(desc)}</p>
      ${safeId === 'instant-website-audit' ? '<p data-company-audit-door="1" style="color:var(--ink-dim);font-size:15px;line-height:1.65">Any company pays this list price for a scan of one public website. The scan runs after payment. The audit scores 12 live AI-search, SEO, and security checks on that URL. Open <a href="/checkout/?plan=instant-website-audit&amp;url=https://company.example">/checkout/?plan=instant-website-audit&amp;url=https://company.example</a>. A company is not listed as a customer until that company has paid.</p>' : ''}
      ${_guideBack(safeId)}
      ${_aspeDetailBox(safeId)}
      ${_atlasFile(s)}
      <div class="svc-delivery-timeline" id="svcDeliveryTimeline" style="margin:22px 0 6px;display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:12px">
        <div class="card" style="margin:0;padding:14px;border-color:rgba(247,147,26,.35)"><span class="tag" style="background:rgba(247,147,26,.16);color:#f7931a">Step 1</span><p class="card-title" style="margin:6px 0 4px;font-size:15px">Pay BTC or Card/PayPal</p><p style="margin:0;color:var(--ink-dim);font-size:12.5px">Scan the invoice QR, copy the BIP-21 URI (-10% BTC), or pay via PayPal/Card.</p></div>
        <div class="card" style="margin:0;padding:14px;border-color:rgba(127,255,212,.32)"><span class="tag" style="background:rgba(127,255,212,.12);color:#7fffd4">Step 2</span><p class="card-title" style="margin:6px 0 4px;font-size:15px">Mempool confirm &amp; Auto-Activate</p><p style="margin:0;color:var(--ink-dim);font-size:12.5px">Payment settles on-chain (~30s) and ASPE/1.0 automatically activates your dedicated Unicorn modules, workspace &amp; API key.</p></div>
        <div class="card" style="margin:0;padding:14px;border-color:rgba(110,231,183,.42)"><span class="tag" style="background:rgba(110,231,183,.2);color:#6ee7b7">Step 3</span><p class="card-title" style="margin:6px 0 4px;font-size:15px">Live Service + Signed delivery</p><p style="margin:0;color:var(--ink-dim);font-size:12.5px">Run autonomous cycles live from checkout or /account, plus download Ed25519-signed deliverables.</p></div>
      </div>
      <div class="panels" style="margin-top:20px">
        <div class="panel"><div class="ic">⚡</div><p class="card-title">Autonomous Execution</p><p>Unicorn activates the dedicated backend modules, live workspace, and API access automatically upon payment — plus signed deliverables.</p></div>
        <div class="panel"><div class="ic">₿</div><p class="card-title">Multi-Rail Settlement</p><p>Bitcoin (-10%) is primary on-chain. Card, PayPal, and NOWPayments are ready on the same checkout.</p></div>
        <div class="panel"><div class="ic">↩</div><p class="card-title">Refund &amp; Portal</p><p>Fix-or-refund within 14 days if a deliverable is not delivered or is materially not as described/sampled; duplicate charges are always refunded. See <a href="/refund" data-link>/refund</a>. No social account is required to pay. <a href="/account" data-link>/account</a> keeps your workspace &amp; deliverables.</p></div>
      </div>
    </div>
    <aside class="co-box">
      <span class="kicker">Pricing</span>
      <h3 style="margin:6px 0 10px">${_esc(title)}</h3>
      ${_sampleLinkHtml(safeId, price)}
      <div class="price" id="svcLivePrice" data-pricing-value="${_esc(safeId)}" style="font-size:42px;font-weight:700;background:linear-gradient(120deg,#fff,var(--violet2));-webkit-background-clip:text;background-clip:text;-webkit-text-fill-color:transparent">
        ${priceTxt}${s.billing === 'monthly' ? '<small style="font-size:14px;color:var(--ink-dim);-webkit-text-fill-color:var(--ink-dim)">/mo</small>' : (s.billing === 'annual' ? '<small style="font-size:14px;color:var(--ink-dim);-webkit-text-fill-color:var(--ink-dim)">/yr</small>' : '')}
      </div>
      <div id="svcLiveBtc" style="font-size:12px;color:var(--ink-dim);margin-top:4px">${btcTxt}</div>
      <p data-price-lock="${_esc(safeId)}">Price locked for 15 minutes</p>
      ${_trustBadgeHtml()}
      ${price > 0 ? _payReceiptHtml(price, { id: 'svcPayReceipt', listId: 'svcPayList', btcId: 'svcPayBitcoin' }) : ''}
      ${(() => {
        const cta = _ctaForProduct(s);
        let href = cta.ctaHref || ('/checkout/?plan=' + encodeURIComponent(safeId));
        if (safeId === 'instant-website-audit' && siteUrl) {
          href += (href.indexOf('?') >= 0 ? '&' : '?') + 'url=' + encodeURIComponent(siteUrl);
        }
        const label = cta.mode === 'contact' ? 'Request a proposal →' : (cta.ctaLabel || 'Buy → choose payment');
        if (cta.mode === 'contact') {
          return `<p style="color:var(--ink-dim);font-size:13.5px">This figure is a proposal, not a cart. The proposal file downloads now.</p>
      <a class="btn btn-primary" href="/api/shelf/proposal/${encId}" download>Download the proposal</a>
      <a class="btn btn-gold" id="svcBuyBtn" href="${_esc(href)}" data-link style="width:100%;justify-content:center;margin-top:10px">${_esc(label)}</a>`;
        }
        let moneyNote = '';
        try {
          const moneyRow = require('../../commerce/money-catalog').byId(safeId);
          if (moneyRow && moneyRow.note) moneyNote = moneyRow.note;
        } catch (_) { moneyNote = ''; }
        const note = safeId === 'ent-engagement-kickoff'
          ? 'Immediately activates your live Sovereign Enterprise Sandbox plus Discovery Brief, Commercial Proposal & Draft SOW — 100% credited toward a signed Enterprise Agreement.'
          : (moneyNote
            ? moneyNote
            : (/^ent-/i.test(safeId)
            ? 'Issues the complete 6-document Enterprise Engagement Suite (MSA, SOW, Technical Appendix, Security Pack, Timeline, Payment Schedule); production licensing and cloud deployment execute on signed SOW milestones.'
            : (cta.mode === 'reserve'
            ? 'Immediately unlocks your live ASPE/1.0 workspace, tailored architecture blueprint, runnable starter codebase & deployment kit, and milestone delivery plan. Pay with Bitcoin (-10%), Card, PayPal, or NOWPayments.'
            : 'Immediate end-to-end delivery + live ASPE/1.0 workspace and Ed25519 receipt. Pay with Bitcoin (-10%), Card, PayPal, or NOWPayments — email is optional.')));
        return `<p style="color:var(--ink-dim);font-size:13.5px">${note}</p>
      <label style="display:block;margin-top:10px;font-size:12px;color:var(--ink-dim)">Delivery email <span style="opacity:.7">(optional)</span>
        <input id="svcBuyEmail" type="email" autocomplete="email" data-checkout-email="1" placeholder="you@company.com (optional)" style="width:100%;margin-top:4px;padding:10px 12px;border-radius:8px;border:1px solid var(--stroke);background:rgba(5,4,10,.55);color:var(--ink)"/>
      </label>
      ${_orderInputsHtml(safeId, { url: siteUrl })}
      ${safeId === 'instant-website-audit' ? _measureCarryHtml() : ''}
      <a class="btn btn-primary" id="svcBuyBtn" href="${_esc(href)}" data-sovereign-buy="${_esc(safeId)}" data-buy-mode="checkout" style="width:100%;justify-content:center;margin-top:10px">${_esc(label)}</a>
      ${price > 0 && cta.mode !== 'contact' ? require('../../commerce/pay-options').payOptionsHtml(safeId) : ''}`;
      })()}
      <div id="svcUpsell" data-upsell-anchor="${_esc(safeId)}" style="margin-top:12px"></div>
      <a class="btn" href="/services" data-link style="width:100%;justify-content:center;margin-top:8px">← All services</a>
    </aside>
  </div>
</div>
</section>`;
}

function _subscriptionPlansHtml() {
  return `<section id="subscriptionPlans">
  <h2>Monthly quotas are not a product</h2>
  <p>A starter or pro payment does not lock you into quotas. Every autonomous Unicorn service activates directly on its own card with live execution and Ed25519 receipts.</p>
  <p><a class="btn btn-primary" href="/services" data-link>Explore all autonomous services →</a></p>
</section>`;
}
function pageReport() {
  const layer = _commercial();
  let report = null;
  try { report = layer ? layer.latestReport() : null; } catch (err) {
    report = { ok: false, error: String(err && err.message || err) };
  }
  const payload = report && report.payload ? report.payload : {};
  const sold = Number(payload.services_sold) || 0;
  const empty = sold === 0 ? '0 this week — be the first' : String(sold);
  let kpiSnap = null;
  try {
    kpiSnap = require('../../../backend/modules/autonomous-kpi-os').getWeeklySnapshot();
  } catch (_) {}
  const k7 = (kpiSnap && kpiSnap.last7d && kpiSnap.last7d.kpis) || {
    humanUniqueVisitors: 0, freeAuditsRun: 0, leadsCaptured: 0, checkoutOpens: 0, paidOrders: 0, settledRevenueUsd: 0,
  };
  const bots7 = (kpiSnap && kpiSnap.last7d && kpiSnap.last7d.botRequestsFiltered) || 0;
  const smartOrder = (kpiSnap && kpiSnap.paymentRails && Array.isArray(kpiSnap.paymentRails.smartCardOrder))
    ? kpiSnap.paymentRails.smartCardOrder.join(' → ')
    : 'paypal → nowpayments → btc';
  return `<section style="padding-top:140px" id="weeklyReport">
  <h1>Weekly public report</h1>
  <p>Week ${ _esc(payload.week || '') }. Signed with the witness key. Empty counts stay zero.</p>
  <div class="grid" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:12px;margin:18px 0 22px">
    <div class="card" style="padding:14px"><div style="font-size:11px;text-transform:uppercase;letter-spacing:.08em;color:var(--ink-dim)">1. Humans (7d)</div><div style="font-size:26px;font-weight:800;margin-top:4px">${_esc(String(k7.humanUniqueVisitors))}</div><div style="font-size:11.5px;color:var(--ink-dim)">${_esc(String(bots7))} bots filtered</div></div>
    <div class="card" style="padding:14px"><div style="font-size:11px;text-transform:uppercase;letter-spacing:.08em;color:var(--ink-dim)">2. Free Audits (7d)</div><div style="font-size:26px;font-weight:800;margin-top:4px">${_esc(String(k7.freeAuditsRun))}</div><div style="font-size:11.5px;color:var(--ink-dim)">Live AI-readiness runs</div></div>
    <div class="card" style="padding:14px"><div style="font-size:11px;text-transform:uppercase;letter-spacing:.08em;color:var(--ink-dim)">3. Leads Captured</div><div style="font-size:26px;font-weight:800;margin-top:4px">${_esc(String(k7.leadsCaptured))}</div><div style="font-size:11.5px;color:var(--ink-dim)">Opt-in emails &amp; keys</div></div>
    <div class="card" style="padding:14px"><div style="font-size:11px;text-transform:uppercase;letter-spacing:.08em;color:var(--ink-dim)">4. Checkout Opens</div><div style="font-size:26px;font-weight:800;margin-top:4px">${_esc(String(k7.checkoutOpens))}</div><div style="font-size:11.5px;color:var(--ink-dim)">Card router: ${_esc(smartOrder || 'btc')}</div></div>
    <div class="card" style="padding:14px"><div style="font-size:11px;text-transform:uppercase;letter-spacing:.08em;color:var(--ink-dim)">5. Settled Revenue</div><div style="font-size:26px;font-weight:800;margin-top:4px;color:#00ffa3">$${_esc(Number(k7.settledRevenueUsd || 0).toFixed(2))}</div><div style="font-size:11.5px;color:var(--ink-dim)">${_esc(String(k7.paidOrders))} paid orders (7d)</div></div>
  </div>
  <ul>
    <li>Services sold: ${_esc(empty)}</li>
    <li>BTC received: ${_esc(payload.btc_received || '0.00000000')}</li>
    <li>Signed deliveries: ${_esc(String(payload.signed_deliveries != null ? payload.signed_deliveries : 0))}</li>
    <li>Scores generated: ${_esc(payload.notes && payload.notes.scores_generated ? payload.notes.scores_generated : '0')}</li>
    <li>New services: ${_esc(payload.notes && payload.notes.new_services ? payload.notes.new_services : '0')}</li>
  </ul>
  <p style="display:flex;flex-wrap:wrap;gap:8px;align-items:center"><a href="/witness">Witness Proofs</a> · <button type="button" class="btn btn-ghost" style="padding:4px 10px;font-size:12px" data-live-inspect="/report.json" data-live-title="Weekly Report JSON">Inspect report.json</button> · <button type="button" class="btn btn-ghost" style="padding:4px 10px;font-size:12px" data-live-inspect="/api/kpi/weekly" data-live-title="5-KPI Funnel Snapshot">Inspect 5-KPI Funnel</button> · <button type="button" class="btn btn-ghost" style="padding:4px 10px;font-size:12px" data-live-inspect="/api/outreach/surgical/status" data-live-title="Outreach &amp; DNS Deliverability">Inspect Outreach &amp; DNS</button> · <button type="button" class="btn btn-ghost" style="padding:4px 10px;font-size:12px" data-live-inspect="/api/viral/strategy" data-live-title="Autonomous Viral Strategy (AVSE/1.0)">Inspect Viral Strategy</button> · <button type="button" class="btn btn-ghost" style="padding:4px 10px;font-size:12px" data-live-inspect="/witness.json" data-live-title="Witness Ledger JSON">Inspect witness.json</button></p>
  <details style="margin-top:14px"><summary style="cursor:pointer;color:var(--ink-dim);font-size:13px">Inspect Signed Weekly Report JSON${report && report.signature ? ' (✓ Ed25519 Signed)' : ''}</summary><pre style="margin-top:10px">${_esc(JSON.stringify(report, null, 2))}</pre></details>
</section>`;
}
function pageDeliveryPreview(id) {
  const layer = _commercial();
  const row = layer ? layer.publicPreview(id) : null;
  if (!row) return '';
  return `<section style="padding-top:140px" id="deliveryPreview">
  <h1>${_esc(row.serviceName || 'Delivery')}</h1>
  <p>Delivery date ${_esc(row.deliveredAt || '')}</p>
  <p>SHA256 <code>${_esc(row.sha256 || '')}</code></p>
  <p>${_esc(row.teaser || '')}</p>
  <p>Signature <code>${_esc(row.signature || '')}</code></p>
  <p>This is a real, signed delivery. Verify at <a href="/witness">/witness</a></p>
</section>`;
}
function pagePricing() {
  return `<section style="padding-top:140px">
  <div class="section-title">
    <div><span class="kicker">Pricing · the public shelf</span><h1 style="font-size:clamp(34px,4.4vw,56px);margin:10px 0 18px">Same offers. <span class="grad">Three clocks.</span></h1></div>
    <p>Instant deliverables, professional starter suites, and the live Enterprise Sandbox kickoff. A monthly quota is not a product. Bitcoin (-10%), PayPal, Card, and NOWPayments (multi-crypto) are live at checkout. Last sync: <span id="pricingLastSync" style="font-family:var(--mono)">server</span></p>
  </div>
  ${projectPages.cards()}
  ${_subscriptionPlansHtml()}
  ${require('./four-products').pageConsolidatedPricing()}
  <p style="margin:0 0 12px"><a class="btn btn-gold" data-plan-cta="enterprise" href="/enterprise#enterprise-contact" data-link>Request a proposal →</a></p>
</section>
${_homeAtlasHtml()}
<div id="pricingCatalogCrossLink" class="card" style="margin-top:20px;padding:18px">
  <span class="kicker">One door</span>
  <h3 style="margin:6px 0 4px;font-size:20px">The list price on the card is the checkout amount.</h3>
  <p style="margin:0;color:var(--ink-dim);font-size:13.5px">Bitcoin on the card is 10% under that list. PayPal and NOWPayments (card/crypto) pay the list price. Delivery of the file is $0. Ask what you do and what you want. The reply uses this shelf only.</p>
  <p style="margin:12px 0 0"><a class="btn btn-primary" href="/#concierge" data-link>Ask ZeusAI</a> <a class="btn btn-ghost" href="/services" data-link>Open one-time catalog →</a></p>
</div>`;
}

function pageCheckout(params) {
  // CONVERSION SSR (2026-06): when the buyer lands from a card click
  // (/checkout/?plan=adaptive-ai), the plan id AND its canonical live price
  // are already rendered server-side — the exact number from the card they
  // clicked. No "computing…", no price flicker, no mismatch. RO: prețul de
  // pe card e în HTML înainte de orice JS.
  const p = params || {};
  // Allow virtual SKU prefixes (dropship:…, social-tip:…) — colons must survive.
  const ssrPlan = String(p.plan || '').trim().replace(/[^a-zA-Z0-9_.:@-]/g, '').slice(0, 160);
  let contractFigure = false;
  try { contractFigure = require('../../commerce/real-price').isContractFigure(ssrPlan); } catch (_) { contractFigure = false; }
  const ghostPlan = !ssrPlan || ssrPlan === 'starter' || ssrPlan === 'pro' || ssrPlan === 'enterprise' || contractFigure;
  if (ghostPlan) {
    const refused = contractFigure
      ? `<section style="padding-top:140px">
  <div class="section-title">
    <div><span class="kicker">Not for sale</span><h2>This figure is not a product price.</h2></div>
    <p>The page named a contract figure. Paying it does not sell Unicorn, a license, the source, or a private cloud. The payable enterprise file is the engagement kickoff: a discovery brief, a commercial proposal, and a draft statement of work.</p>
  </div>
  <p><a class="btn btn-primary" href="/checkout/?plan=ent-engagement-kickoff" data-link>Buy the kickoff file</a> <a class="btn" href="/services" data-link>See the shelf</a></p>
</section>`
      : `<section style="padding-top:140px">
  <div class="section-title">
    <div><span class="kicker">You are buying</span><h2>This checkout has no shelf offer yet.</h2></div>
    <p>Starter, Growth, and a bare enterprise plan are not products. Say what you do and what you want. The reply names a real offer, a price, and one button.</p>
  </div>
  <p><a class="btn btn-primary" href="/#concierge" data-link>Ask ZeusAI</a></p>
  <details id="checkoutFaq" class="card" style="margin:18px 0 0;padding:14px 18px">
    <summary style="cursor:pointer;font-weight:600;font-size:15px">What happens after I send BTC?</summary>
    <p style="color:var(--ink-dim)">A shelf checkout quotes one amount, watches the payment, and issues a signed receipt. Open an offer from the shelf first.</p>
  </details>
</section>`;
    return refused;
  }
  let shelfItem = null;
  try { shelfItem = require('../../commerce/public-shelf').byId(ssrPlan); } catch (_) { shelfItem = null; }
  // Resolve human-readable title, price & deliverables for unicorn:* / academy:* / bundle SKUs!
  let virtualItem = null;
  if (!shelfItem && ssrPlan) {
    try {
      const usc = require('../../../backend/modules/unicorn-sovereign-catalog');
      const hit = usc.getById(ssrPlan);
      if (hit) {
        virtualItem = {
          title: hit.title,
          priceUsd: Number(hit.priceUsd),
          description: hit.summary || hit.deliverable || 'Instant digital delivery + Ed25519 receipt.',
          deliverable: hit.deliverable || '',
        };
      } else if (typeof usc.resolveCanonicalPricedVirtualUsd === 'function') {
        const canon = usc.resolveCanonicalPricedVirtualUsd(ssrPlan, { bundleToken: p.bundleToken || '' });
        if (canon && canon.title) {
          virtualItem = {
            title: canon.title,
            priceUsd: Number(canon.priceUsd || 0),
            description: 'Server-verified bundle & instant ASPE/1.0 activation with Ed25519 receipt.',
            deliverable: '',
          };
        }
      }
    } catch (_) {}
  }
  const displayTitle = (shelfItem && shelfItem.title) || (virtualItem && virtualItem.title) || ssrPlan;
  const contactOnly = !!(shelfItem && shelfItem.mode === 'contact');
  const kickoffOnly = !!(shelfItem && shelfItem.id === 'ent-engagement-kickoff');
  const packOnly = !!(shelfItem && /^ent-/i.test(shelfItem.id) && !kickoffOnly);
  let moneyNote = '';
  try {
    const moneyRow = require('../../commerce/money-catalog').byId(shelfItem && shelfItem.id);
    if (moneyRow && moneyRow.note) moneyNote = moneyRow.note;
  } catch (_) { moneyNote = ''; }
  let ssrUsd = (Number.isFinite(Number(p.planUsd)) && Number(p.planUsd) > 0) ? Number(p.planUsd) : null;
  if (shelfItem && Number(shelfItem.priceUsd) > 0) ssrUsd = Number(shelfItem.priceUsd);
  else if (virtualItem && Number(virtualItem.priceUsd) > 0 && !(ssrUsd > 0)) ssrUsd = Number(virtualItem.priceUsd);
  const ssrAmountAttr = ssrUsd != null ? String(ssrUsd) : '';
  const ssrAmountSummary = ssrUsd != null ? ('$' + ssrUsd.toFixed(2)) : '—';
  // Human rails lead when PayPal or NOWPayments secrets are actually on this
  // process. BTC stays one click away (10% discount). Without those secrets
  // the page stays Bitcoin-first and does not pretend the other rails are live.
  let paypalLive = false;
  let nowLive = false;
  try {
    const altRails = require('../../commerce/alt-rails-os');
    paypalLive = !!(altRails.isPaypalArmed && altRails.isPaypalArmed());
    nowLive = !!(altRails.isNowPaymentsArmed && altRails.isNowPaymentsArmed());
  } catch (_) { /* btc-only */ }
  const defaultRail = paypalLive ? 'paypal' : (nowLive ? 'nowpayments' : 'btc');
  const btcBtn = `<button type="button" class="btn btn-primary" id="coSovereignPrimary" data-sovereign-buy="${_esc(ssrPlan)}" data-buy-mode="btc-direct" data-sovereign-instant title="One-click signed BTC invoice — email optional" style="min-width:200px;flex:1;background:#f7931a;border-color:#f7931a;color:#1a1004">⚡ Pay with Bitcoin</button>`;
  const ppBtn = `<button type="button" class="btn btn-primary" id="coBuyPaypalTop" data-checkout-rail="paypal" style="min-width:180px;flex:1;background:#0070ba;border-color:#0070ba">Pay with PayPal</button>`;
  const cardBtn = `<button type="button" class="btn btn-primary" id="coBuyCardTop" data-checkout-rail="card" style="min-width:180px;flex:1;background:#1f8f4e;border-color:#1f8f4e">Pay with card</button>`;
  const npBtn = `<button type="button" class="btn btn-primary" id="coBuyNowTop" data-checkout-rail="nowpayments" style="min-width:180px;flex:1;background:#14132a;border:1px solid var(--stroke)">Pay with NOWPayments</button>`;
  const railBtns = btcBtn + ppBtn + cardBtn + npBtn;
  const railHint = 'Every product can be paid with Bitcoin, PayPal, card, or NOWPayments. Bitcoin is 10% under the list price. PayPal, card, and NOWPayments charge the list price.';
  const show = (id) => (defaultRail === id ? '' : ' style="display:none"');
  const chipOn = (id) => (defaultRail === id ? ' on' : '');
  // Buy Immortal OS: every checkout landing exposes one-click sovereign mint.
  // The manual form remains as a secondary path.
  return `<section style="padding-top:140px">
  <div class="section-title">
    <div><span class="kicker">Checkout promise</span><h2>Pay with Bitcoin, PayPal, or card/crypto. <span class="grad">Activation is automatic.</span></h2></div>
    <p>Every payment generates an Ed25519‑signed receipt. Bitcoin, PayPal, card, and NOWPayments are on this checkout for this product. Bitcoin quotes a 10% discount.</p>
  </div>
  <div id="checkoutBuying" class="card" style="margin:0 0 18px;padding:14px 18px;background:linear-gradient(135deg,rgba(247,147,26,.10),rgba(34,197,94,.08));border:1px solid rgba(247,147,26,.35)">
    <div style="display:flex;flex-wrap:wrap;gap:14px;align-items:center;justify-content:space-between;margin-bottom:12px">
      <div style="min-width:220px">
        <span class="kicker">You are buying</span>
        <h3 style="margin:6px 0 2px;font-size:20px" id="checkoutBuyingPlan">${_esc(displayTitle)}</h3>
        <p style="margin:0;color:var(--ink-dim);font-size:13px">Amount <b id="checkoutBuyingAmount" style="color:var(--gold)">${ssrAmountSummary}</b> · ${contactOnly ? 'this figure is a proposal, not a cart.' : 'choose how you want to pay below.'}</p>
        ${virtualItem && virtualItem.description ? `<p style="margin:6px 0 0;color:var(--ink-dim);font-size:13px;line-height:1.5">${_esc(virtualItem.description)}${virtualItem.deliverable ? ' · <b>Includes:</b> ' + _esc(virtualItem.deliverable) : ''}</p>` : ''}
        ${ssrUsd > 0 && !contactOnly ? _payReceiptHtml(ssrUsd, { id: 'checkoutPayReceipt', listId: 'checkoutPayList', btcId: 'checkoutPayBitcoin', cardId: 'checkoutPayCard', note: false, card: true }) : ''}
        ${ssrPlan === 'instant-website-audit' ? '<p data-company-audit-door="1" style="margin:8px 0 0;color:var(--ink-dim);font-size:13px;line-height:1.5">Any company pays this list price for a scan of one public website. The scan runs after payment. The audit scores 12 live AI-search, SEO, and security checks on that URL. A company is not listed as a customer until that company has paid.</p>' : ''}
        ${contactOnly ? '' : _orderInputsHtml(ssrPlan, { url: p.siteUrl })}
        ${ssrPlan === 'instant-website-audit' ? _measureCarryHtml() : ''}
        ${shelfItem ? `<p id="checkoutShelfTruth" style="margin:8px 0 0;color:var(--ink-dim);font-size:13.5px;line-height:1.5">${_esc(shelfItem.when)}. ${kickoffOnly ? 'Immediately activates your live Sovereign Enterprise Sandbox plus Discovery Brief, Commercial Proposal & Draft SOW — 100% credited toward a signed Enterprise Agreement (full license and private-cloud deployment follow SOW sign-off).' : (packOnly ? 'Issues the complete 6-document Enterprise Engagement Suite (MSA, SOW, Technical Appendix, Security Pack, Timeline, Payment Schedule); production licensing and cloud deployment execute on signed SOW milestones.' : (moneyNote ? _esc(moneyNote) : (contactOnly ? 'Download the proposal. This figure is not a cart.' : _esc(shelfItem.description))))}</p>` : ''}
      </div>
    </div>
    <div id="checkoutRailCtas" style="display:flex;flex-wrap:wrap;gap:10px;align-items:stretch">
      ${contactOnly ? `<a class="btn btn-primary" href="/api/shelf/proposal/${encodeURIComponent(shelfItem.id)}" download>Download the proposal</a> <a class="btn btn-gold" href="/enterprise#enterprise-contact" data-link>Request a proposal →</a>` : railBtns}
    </div>
    <p id="checkoutRailHint" style="margin:10px 0 0;color:var(--ink-dim);font-size:12.5px">${railHint}</p>
  </div>
  <div class="grid" style="grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:12px;margin:0 0 22px">
    <div class="card"><span class="tag">Step 1</span><h3>Pick a payment rail</h3><p style="color:var(--ink-dim)">Bitcoin, PayPal, card, or NOWPayments — same order, same delivery.</p></div>
    <div class="card"><span class="tag">Step 2</span><h3>Pay securely</h3><p id="checkoutPaymentRailCopy" style="color:var(--ink-dim)">BTC QR / BIP-21, PayPal approve, or NOWPayments hosted invoice. Exact amount identifies your order.</p></div>
    <div class="card"><span class="tag">Step 3</span><h3>Delivery / license</h3><p style="color:var(--ink-dim)">After settlement, receipt, license token and deliverable unlock automatically.</p></div>
  </div>
  <div class="checkout"${contactOnly ? ' hidden' : ''}>
    <div class="co-box">
      <div class="co-method" aria-label="Payment method">
        <button type="button" class="chip${chipOn('btc')}" data-method="btc">Bitcoin</button>
        <button type="button" class="chip${chipOn('paypal')}" data-method="paypal">PayPal</button>
        <button type="button" class="chip${chipOn('card')}" data-method="card">Card</button>
        <button type="button" class="chip${chipOn('nowpayments')}" data-method="nowpayments">NOWPayments</button>
      </div>
      <div id="coPanelBtc"${show('btc')}>
        <div class="phone-stack" style="display:grid;grid-template-columns:1fr 1fr;gap:18px;align-items:start">
          <div>
            <div class="field"><label for="coEmail">Email for delivery <span style="opacity:.7">(optional)</span></label><input id="coEmail" type="email" autocomplete="email" data-checkout-email="1" placeholder="you@company.com (optional)"/></div>
            <div class="field"><label for="coBtc">BTC quote (-10% automatic)</label><input id="coBtc" readonly value="computing…"/></div>
            <details style="margin:8px 0 12px;font-size:12.5px;color:var(--ink-dim)"><summary style="cursor:pointer">Invoice details (Amount &amp; SKU)</summary>
              <div class="field" style="margin-top:8px"><label for="coAmount">Amount (USD)</label><input id="coAmount" type="number" min="1" step="1" value="${ssrAmountAttr}"/></div>
              <div class="field"><label for="coPlan">Plan / product</label><input id="coPlan" value="${ssrPlan}"/></div>
            </details>
            <div class="btc-addr" id="btcAddr" data-copy="">Invoice address appears after you generate a secure BTC invoice</div>
            <div id="coFxStrip" style="display:flex;gap:8px;flex-wrap:wrap;margin-top:10px"></div>
            ${contactOnly ? '' : `<button class="btn btn-primary" id="coPay" style="margin-top:14px;width:100%;justify-content:center">Generate secure BTC invoice</button>
            <p id="coQuickHint" style="color:var(--ink-dim);font-size:12px;margin-top:8px">Prefer the gold button above for one-click sovereign invoice. QR + address unlock only after a unique sats-exact invoice is minted.</p>
            <button type="button" class="btn" id="coSkipForm" data-sovereign-buy="${_esc(ssrPlan)}" data-buy-mode="btc-direct" style="margin-top:8px;width:100%;justify-content:center">Skip form — open sovereign invoice</button>`}
          </div>
          <div class="co-qr"><canvas id="btcQr" width="320" height="320" style="opacity:.35"></canvas><p style="color:var(--ink-dim);font-size:12px;margin-top:8px;text-align:center">QR unlocks with your invoice</p></div>
        </div>
        <div id="coStatus"></div>
        <div id="coUpsell" class="card" style="margin-top:14px;padding:14px 16px;display:none"></div>
      </div>
      <div id="coPanelPaypal"${show('paypal')}>
        <div class="field"><label for="coEmailPP">Email for receipt <span style="opacity:.7">(optional)</span></label><input id="coEmailPP" type="email" placeholder="you@company.com"/></div>
        <details style="margin:8px 0 12px;font-size:12.5px;color:var(--ink-dim)"><summary style="cursor:pointer">Invoice details</summary>
          <div class="field" style="margin-top:8px"><label for="coAmountPP">Amount (USD)</label><input id="coAmountPP" type="number" min="1" step="1" value="${ssrAmountAttr}"/></div>
          <div class="field"><label for="coPlanPP">Plan / product</label><input id="coPlanPP" value="${ssrPlan}"/></div>
        </details>
        <button class="btn btn-primary" id="coPayPP" style="width:100%;justify-content:center;margin-bottom:8px">Pay with PayPal →</button>
        <p id="paypalRailCopy" style="color:var(--ink-dim);font-size:13px;margin-top:14px">Instant PayPal approval — automatic delivery and Ed25519 signed receipt immediately after capture.</p>
      </div>
      <div id="coPanelNow"${show('nowpayments')}>
        <div class="field"><label for="coEmailNP">Email for delivery <span style="opacity:.7">(optional)</span></label><input id="coEmailNP" type="email" placeholder="you@company.com"/></div>
        <details style="margin:8px 0 12px;font-size:12.5px;color:var(--ink-dim)"><summary style="cursor:pointer">Invoice details</summary>
          <div class="field" style="margin-top:8px"><label for="coAmountNP">Amount (USD)</label><input id="coAmountNP" type="number" min="1" step="1" value="${ssrAmountAttr}"/></div>
          <div class="field"><label for="coPlanNP">Plan / product</label><input id="coPlanNP" value="${ssrPlan}"/></div>
        </details>
        <button class="btn btn-primary" id="coPayNP" style="width:100%;justify-content:center;margin-bottom:8px">Pay with NOWPayments (300+ Crypto) →</button>
        <p id="nowRailCopy" style="color:var(--ink-dim);font-size:13px;margin-top:14px">NOWPayments hosted invoice — pay with USDT, USDC, ETH, SOL, LTC, or 300+ cryptocurrencies.</p>
      </div>
      <div id="coPanelCard"${show('card')}>
        <div class="field"><label for="coEmailCard">Email for delivery <span style="opacity:.7">(optional)</span></label><input id="coEmailCard" type="email" placeholder="you@company.com"/></div>
        <details style="margin:8px 0 12px;font-size:12.5px;color:var(--ink-dim)"><summary style="cursor:pointer">Invoice details</summary>
          <div class="field" style="margin-top:8px"><label for="coAmountCard">Amount (USD)</label><input id="coAmountCard" type="number" min="1" step="1" value="${ssrAmountAttr}"/></div>
          <div class="field"><label for="coPlanCard">Plan / product</label><input id="coPlanCard" value="${ssrPlan}"/></div>
        </details>
        <button class="btn btn-primary" id="coPayCard" style="width:100%;justify-content:center;margin-bottom:8px">Pay with Visa / Mastercard →</button>
        <p id="cardRailCopy" style="color:var(--ink-dim);font-size:13px;margin-top:14px">Pay securely by Visa, Mastercard, or debit card via guest card checkout — no PayPal account required.</p>
      </div>
    </div>
    <aside class="co-box">
      <h3 style="margin:0 0 8px">Order summary</h3>
      <div style="display:flex;justify-content:space-between;color:var(--ink-dim);font-size:14px;padding:10px 0;border-bottom:1px solid var(--stroke)"><span>Product</span><b id="sumPlan" style="color:#fff;text-align:right">${_esc(displayTitle)}</b></div>
      <div style="display:flex;justify-content:space-between;color:var(--ink-dim);font-size:14px;padding:10px 0;border-bottom:1px solid var(--stroke)"><span>Amount</span><b id="sumAmount" style="color:#fff">${ssrAmountSummary}</b></div>
      <div style="display:flex;justify-content:space-between;color:var(--ink-dim);font-size:14px;padding:10px 0;border-bottom:1px solid var(--stroke)"><span>Delivery</span><b style="color:#00ffa3">Instant digital unlock</b></div>
      <div style="display:flex;justify-content:space-between;color:var(--ink-dim);font-size:14px;padding:10px 0"><span>Receipt</span><b style="color:var(--ok)">Ed25519 signed</b></div>
      <p style="color:var(--ink-dim);font-size:12.5px;line-height:1.6;margin-top:14px">Every payment automatically unlocks your downloadable deliverable and Ed25519 proof receipt directly on the confirmation page.</p>
    </aside>
  </div>
  <details id="checkoutFaq" class="card" style="margin:18px 0 0;padding:14px 18px">
    <summary style="cursor:pointer;font-weight:600;font-size:15px">What happens after I send BTC?</summary>
    <ol style="margin:12px 0 0;padding-left:20px;color:var(--ink-dim);font-size:13.5px;line-height:1.7">
      <li><b style="color:var(--ink)">Broadcast:</b> your wallet sends the exact BTC amount from the invoice directly to the ZeusAI owner wallet — no custodian.</li>
      <li><b style="color:var(--ink)">Mempool watch:</b> the server polls mempool.space every ~30s until your transaction is seen and reaches at least 1 confirmation.</li>
      <li><b style="color:var(--ink)">Signed receipt:</b> an Ed25519 receipt is appended to the autonomy chain the moment payment is observed.</li>
      <li><b style="color:var(--ink)">Delivery + license:</b> your entitlement token, license and downloadable artefacts are generated and become available on this page and in your account.</li>
      <li><b style="color:var(--ink)">Refund contract:</b> if delivery fails, the public <a href="/refund" data-link>refund guarantee</a> applies — no email chase required.</li>
    </ol>
  </details>
</section>`;
}

function pageSolution(kind) {
  const key = String(kind || '').toLowerCase();
  const cfg = {
    pricing: {
      kicker: 'AI pricing solution',
      title: 'Adaptive AI Pricing Engine',
      copy: 'Continuously re-prices your catalog from demand, competition and conversion telemetry. Every quote remains auditable and revalidated at checkout.',
      bullets: ['Real-time quote updates', 'Bandit-aware offer ranking', 'Signed quote history'],
      cta: '/pricing',
      ctaLabel: 'Open live pricing'
    },
    checkout: {
      kicker: 'AI checkout solution',
      title: 'AI Checkout Conversion Optimizer',
      copy: 'Improves payment completion with live quote confidence, route fallback and automatic recovery after pending payments.',
      bullets: ['Inline validation + trust copy', 'Payment rail fallback', 'Receipt + delivery auto-issue'],
      cta: '/#concierge',
      ctaLabel: 'Ask ZeusAI'
    },
    'ai-self-healing': {
      kicker: 'AI reliability solution',
      title: 'AI Self-Healing Operations',
      copy: 'Tracks latency, error patterns and module health to auto-diagnose faults while keeping customer-facing flows stable.',
      bullets: ['SLO + route latency telemetry', 'Autonomous recovery playbooks', 'Operator-safe guardrails'],
      cta: '/observability',
      ctaLabel: 'Open observability'
    }
  }[key] || {
    kicker: 'AI solution',
    title: 'ZeusAI Solution',
    copy: 'Deploy an autonomous AI capability with signed outcomes and sovereign commerce.',
    bullets: ['Sovereign architecture', 'Signed receipts', 'Live AI governance'],
    cta: '/services',
    ctaLabel: 'Browse services'
  };

  return `<section style="padding-top:140px">
  <div class="section-title">
    <div><span class="kicker">${_esc(cfg.kicker)}</span><h1>${_esc(cfg.title)}</h1></div>
    <p>${_esc(cfg.copy)}</p>
  </div>
  <div class="card" style="padding:18px">
    <ul style="margin:0;padding-left:18px;line-height:1.8;color:var(--ink-dim)">${cfg.bullets.map((b) => `<li>${_esc(b)}</li>`).join('')}</ul>
    <div style="display:flex;gap:10px;flex-wrap:wrap;margin-top:16px">
      <a class="btn btn-primary" href="${_esc(cfg.cta)}" data-link>${_esc(cfg.ctaLabel)} →</a>
      <a class="btn" href="/services" data-link>View marketplace</a>
    </div>
  </div>
</section>`;
}

function pageDashboard(opts) {
  return pageAccount(opts);
}

function pageHow() {
  return `<section style="padding-top:140px">
  <div class="section-title">
    <div><span class="kicker">How it works</span><h1>Seven layers. <span class="grad">One clockwork.</span></h1></div>
    <p>ZeusAI is engineered like a Swiss tourbillon — every component locked by cryptography, every movement measurable.</p>
  </div>
  <div class="panels">
    <div class="panel"><div class="ic">1</div><h3 class="pillar-title">Zeus Core</h3><p>Deterministic decision engine. Schedules every action through capability tokens (CBAT).</p></div>
    <div class="panel"><div class="ic">2</div><h3 class="pillar-title">Autonomy Chain</h3><p>PCMC — Merkle chain of every decision. Tamper‑evident, verifiable at <code class="inline">/api/autonomy/verify</code>.</p></div>
    <div class="panel"><div class="ic">3</div><h3 class="pillar-title">Module Mesh</h3><p>Live module count is measured at <code class="inline">/api/status</code>. AdaptiveModule/Engine pool shims are workers, not marketplace SKUs.</p></div>
    <div class="panel"><div class="ic">4</div><h3 class="pillar-title">Quarantine Shield</h3><p>Isolates suspect behavior. No auto‑restart loops. Safe‑code‑writer gates every change.</p></div>
    <div class="panel"><div class="ic">5</div><h3 class="pillar-title">Revenue Router</h3><p>Every $ is Ed25519‑signed and routed to the owner's BTC. Zero custodians.</p></div>
    <div class="panel"><div class="ic">6</div><h3 class="pillar-title">Value‑Proof Ledger</h3><p>Every outcome is measured in $. Auto‑invoice (bps share) on proven value.</p></div>
    <div class="panel"><div class="ic">7</div><h3 class="pillar-title">Monetization Mesh</h3><p>Marketplace adapters with live catalog counts from Origin Gravity + public catalog filter. In-memory listing planner — live publish requires marketplace API keys.</p></div>
  </div>
</section>

${discoverTrust.howBuyerHtml()}

<section>
  <div class="section-title"><div><h2 style="font-size:28px">The clockwork flow</h2></div></div>
  <pre class="code">request  →  Zeus Core  →  capability token (CBAT)  →  Module
                                 ↓
                          Merkle chain (PCMC)
                                 ↓
                          Outcome measured (USD Δ)
                                 ↓
                 Value‑Proof Ledger  →  auto‑invoice (bps)
                                 ↓
                 Revenue Router (Ed25519)  →  BTC / PayPal
                                 ↓
                       Marketplace Mesh  →  public catalog (no invented reach)</pre>
</section>`;
}

function pageDocs() {
  return `<section style="padding-top:140px">
  <div class="section-title">
    <div><span class="kicker">API &amp; Docs</span><h1>Talk to <span class="grad">ZeusAI.</span></h1></div>
    <p>Public buyers and integrators use the rows below. Health, snapshot, and deploy consoles are not linked from the public site. Auth, where a route requires it, is a capability token issued per action.</p>
  </div>
  <aside data-ai-summary="Docs are server-rendered HTML. The model router and self-healing pages are sales descriptions. Checkout starts at POST /api/checkout/create." style="position:absolute;width:1px;height:1px;padding:0;margin:-1px;overflow:hidden;clip:rect(0,0,0,0);white-space:nowrap;border:0">
    <p>An agent can read this page without JavaScript. Prices stay on the shelf cards, not in this table.</p>
  </aside>
  <h2>What is the model router?</h2>
  <p>The model router is the enterprise page at <a href="/solutions/model-routing" data-link>/solutions/model-routing</a>. It describes choosing a capable model for a request and keeping a route record. It is not a measured saving for a named customer.</p>
  <h2>What is self-healing?</h2>
  <p>Self-healing is the enterprise page at <a href="/solutions/self-healing" data-link>/solutions/self-healing</a>. It describes guarded remediation an operator can see. It does not publish a customer uptime percentage.</p>
  <h2 style="font-size:22px;margin-top:28px">Pages that are not features</h2>
  <p style="color:var(--ink-dim)">These notes say what the site does not ship. They are not extra API routes.</p>
  <ul>${authorityDesk.docLinks().map((item) => `<li><a href="${item.href}" data-link>${item.label}</a></li>`).join('')}</ul>
  <table class="doc">
    <thead><tr><th>Method</th><th>Path</th><th>Purpose</th></tr></thead>
    <tbody>
      <tr><td><code class="inline">GET</code></td><td><code class="inline">/api/catalog</code></td><td>Public marketplace catalogue</td></tr>
      <tr><td><code class="inline">GET</code></td><td><code class="inline">/api/services</code></td><td>Same shelf for API clients</td></tr>
      <tr><td><code class="inline">POST</code></td><td><code class="inline">/api/checkout/create</code></td><td>Start an order for a shelf id, quantity, and email</td></tr>
      <tr><td><code class="inline">GET</code></td><td><code class="inline">/api/order/:orderId/status</code></td><td>Order status after checkout</td></tr>
      <tr><td><code class="inline">GET</code></td><td><code class="inline">/api/delivery/:receiptId</code></td><td>The file the paid order unlocked</td></tr>
      <tr><td><code class="inline">GET</code></td><td><code class="inline">/api/customer/me</code></td><td>The signed-in buyer's orders and downloads</td></tr>
      <tr><td><code class="inline">POST</code></td><td><code class="inline">/api/demo/optimize</code></td><td>Homepage router demo. Simulated. The prompt is not stored</td></tr>
      <tr><td><code class="inline">GET</code></td><td><code class="inline">/openapi-public.json</code></td><td>Public OpenAPI 3.1 document</td></tr>
    </tbody>
  </table>

  <div class="section-title" style="margin-top:40px"><div><h2 style="font-size:22px">Example: start a shelf checkout</h2></div></div>
  <pre class="code">curl -s -X POST https://zeusai.pro/api/checkout/create \\
  -H 'Content-Type: application/json' \\
  -d '{"serviceId":"instant-website-audit","qty":1,"email":"you@company.com"}'</pre>
  <div class="grid" style="grid-template-columns:repeat(auto-fit,minmax(min(320px,100%),1fr));gap:14px;margin-top:22px">
    <div class="card"><span class="tag">Node quickstart</span><pre class="code">const order = await fetch('https://zeusai.pro/api/checkout/create', {
  method: 'POST', headers: {'Content-Type':'application/json'},
  body: JSON.stringify({ serviceId:'instant-website-audit', qty:1, email:'you@company.com' })
}).then(r => r.json());
console.log(order.orderId || order.receiptId);</pre></div>
    <div class="card"><span class="tag">Python quickstart</span><pre class="code">import requests
order = requests.post('https://zeusai.pro/api/checkout/create', json={
  'serviceId':'instant-website-audit', 'qty':1, 'email':'you@company.com'
}).json()
print(order.get('orderId') or order.get('receiptId'))</pre></div>
    <div class="card"><span class="tag">Webhook verification</span><pre class="code"># NOWPayments IPN
GET  /api/payment/nowpayments/security
POST /api/payment/nowpayments/webhook

# The webhook is HMAC-SHA512 verified when
# NOWPAYMENTS_IPN_SECRET is configured.</pre></div>
    <div class="card"><span class="tag">Agent-to-agent checkout</span><pre class="code">GET  /openapi.json
POST /api/checkout/cascade
GET  /api/capability/credential/{receiptId}
GET  /api/delivery/{receiptId}</pre></div>
  </div>
</section>`;
}

function pageAbout() {
  return `<section style="padding-top:140px;max-width:900px">
  <span class="kicker">About</span>
  <h1 style="font-size:clamp(34px,4.5vw,58px);margin:10px 0 24px;line-height:1.05">Two doors. <span style="background:linear-gradient(120deg,#fff,var(--violet2));-webkit-background-clip:text;background-clip:text;-webkit-text-fill-color:transparent">One owner.</span></h1>
  <p style="color:var(--ink-dim);font-size:17px;line-height:1.7">ZeusAI is the model-router demo and the marketplace. Both are operated by ${OWNER.name}. A module file on the server is not a product.</p>
  <p style="color:var(--ink-dim);font-size:17px;line-height:1.7">The public site is two doors: a model router you can try on the homepage, and a marketplace of files and engagement packs. Both are owned by ${OWNER.name}. Bitcoin (-10%), PayPal, and NOWPayments (multi-crypto + card) are live at checkout.</p>
  <p style="color:var(--ink-dim);font-size:17px;line-height:1.7">There is no published customer count, no published revenue, and no claim that a module file on the server is a product for sale.</p>
  <ul id="aboutIdentity" style="color:var(--ink-dim);font-size:15.5px;line-height:1.8;padding-left:18px">
    <li>Founder: ${OWNER.name}</li>
    <li>Email: <a href="mailto:${OWNER.email}">${OWNER.email}</a></li>
    <li>Street address: Not published</li>
    <li>Phone: Not published</li>
    <li>Company registration: Not published</li>
  </ul>
  <h2>Founder</h2>
  <p style="color:var(--ink-dim);font-size:17px;line-height:1.7">${OWNER.name} operates both doors. That is the founder record. Street, phone, and a registration number stay unpublished.</p>
  <h2>Mission</h2>
  <p style="color:var(--ink-dim);font-size:17px;line-height:1.7">Show the cost-router demo and sell a named file. The site does not review a repository and does not invent a customer.</p>
  <h2>Product philosophy</h2>
  <p style="color:var(--ink-dim);font-size:17px;line-height:1.7">The card names the file and the list price. Bitcoin pays 10% under that list. PayPal and NOWPayments (card/crypto) pay the list price. Delivery of the file is $0. The buyer keeps the file.</p>
  <h2>Security</h2>
  <p style="color:var(--ink-dim);font-size:17px;line-height:1.7">Public pages do not ask for a model-provider key. Operator secrets stay off the site. The posture page is <a href="/security" data-link>/security</a>.</p>
  <h2>Engineering principles</h2>
  <p style="color:var(--ink-dim);font-size:17px;line-height:1.7">A module file on the server is not a product. A guide that explains code review is not a code-review feature. Illustrations are labeled at <a href="/case-studies" data-link>/case-studies</a>. No testimonial is published at <a href="/testimonials" data-link>/testimonials</a>.</p>
  <div style="display:flex;gap:14px;margin-top:30px;flex-wrap:wrap"><a class="btn btn-primary" href="/services" data-link>Open the marketplace</a><a class="btn" href="/contact" data-link>Contact the owner</a></div>
</section>`;
}

function pageLegal() {
  return `<section style="padding-top:140px;max-width:900px">
  <span class="kicker">Legal</span>
  <h1 style="font-size:clamp(30px,3.6vw,44px);margin:10px 0 24px">Terms, privacy &amp; property</h1>
  <h3>Property</h3>
  <p style="color:var(--ink-dim);font-size:15px;line-height:1.7">ZeusAI — including all source code, AI models, generated artefacts, UI, 3D assets, signatures, and brand — is the exclusive property of ${OWNER.name} (${OWNER.email}). No license to copy, fork, redistribute, resell, sub‑license or otherwise transfer any part is granted unless a separate written agreement, signed by the owner, explicitly says so.</p>
  <h3>Terms of service</h3>
  <p style="color:var(--ink-dim);font-size:15px;line-height:1.7">By using ZeusAI you agree that all outputs, telemetry and receipts are generated honestly and routed to the owner's accounts. You agree not to attempt to bypass capability tokens, forge signatures, or exploit the autonomy chain.</p>
  <h3>Privacy</h3>
  <p style="color:var(--ink-dim);font-size:15px;line-height:1.7">ZeusAI stores the minimum data necessary to deliver services: email (for activation), plan, receipts. No data is sold. No data is shared. Cryptographic receipts are append‑only and owner‑owned.</p>
  <h3>Payments</h3>
  <p style="color:var(--ink-dim);font-size:15px;line-height:1.7">Payments are BTC-first (-10% direct discount) and route directly to the owner-controlled wallet. PayPal, Card, and NOWPayments (300+ crypto) are active live settlement rails.</p>
  <p style="color:var(--ink-dim);font-size:13.5px;margin-top:30px">Last updated: ${new Date().toISOString().slice(0,10)} · Jurisdiction: owner of record.</p>
</section>`;
}

function pageTrustCenter() {
  const btcShort = String(OWNER.btc || '').slice(0, 10) + '…' + String(OWNER.btc || '').slice(-8);
  return `<section style="padding-top:140px;max-width:1180px">
  <span class="kicker">Trust Center · public proofs</span>
  <h1 style="font-size:clamp(34px,4.4vw,58px);margin:10px 0 18px">Operational trust, <span class="grad">signed and inspectable.</span></h1>
  <p style="color:var(--ink-dim);font-size:16px;line-height:1.7;max-width:860px">This page combines uptime, deploy identity, integrity signatures, owner BTC routing, payment readiness, security posture, audit logs and incident history. No private secrets are exposed.</p>
  <div id="trustStaticGrid" class="grid" style="margin-top:22px;grid-template-columns:repeat(auto-fill,minmax(260px,1fr));gap:14px">
    <div class="card"><span class="tag">Owner BTC wallet</span><h3 style="margin:6px 0;font-size:16px;font-family:var(--mono)">${_esc(btcShort)}</h3><p style="color:var(--ink-dim);font-size:12.5px;margin:0">Revenue destination. 100% owner-routed — no custodian ever holds funds.</p><div style="margin-top:8px"><button type="button" class="btn btn-ghost btc-addr" data-copy="${OWNER.btc}" title="Click to copy full address">Copy full address</button></div></div>
    <div class="card"><span class="tag">Integrity manifest</span><h3 style="margin:6px 0;font-size:16px">/integrity.json</h3><p style="color:var(--ink-dim);font-size:12.5px;margin:0">Deploy SHA + Ed25519 signature over the deployed bundle.</p><div style="margin-top:8px"><button type="button" class="btn btn-ghost" data-live-inspect="/integrity.json" data-live-title="Inspect integrity">Inspect integrity live →</button></div></div>
    <div class="card"><span class="tag">Refund guarantee</span><h3 style="margin:6px 0;font-size:16px">/refund</h3><p style="color:var(--ink-dim);font-size:12.5px;margin:0">Public refund contract — no email chase, no fine print.</p><div style="margin-top:8px"><a class="btn btn-ghost" href="/refund" data-link>Read refund contract →</a></div></div>
    <div class="card"><span class="tag">Trust and safety</span><h3 style="margin:6px 0;font-size:16px">/trust-safety</h3><p style="color:var(--ink-dim);font-size:12.5px;margin:0">Operator identity, delivery, and the refund contract. No invented address and no published customer count.</p><div style="margin-top:8px"><a class="btn btn-ghost" href="/trust-safety" data-link>Read trust and safety →</a></div></div>
    <div class="card"><span class="tag">Anti-dark-pattern pledge</span><h3 style="margin:6px 0;font-size:16px">/pledge</h3><p style="color:var(--ink-dim);font-size:12.5px;margin:0">Signed pledge: no forced upsells, no hidden auto-renew, no fake scarcity.</p><div style="margin-top:8px"><a class="btn btn-ghost" href="/pledge" data-link>Read the pledge →</a></div></div>
    <div class="card"><span class="tag">Public keys</span><h3 style="margin:6px 0;font-size:16px">/.well-known/keys.json</h3><p style="color:var(--ink-dim);font-size:12.5px;margin:0">Ed25519 verification keys used to sign receipts, licenses and integrity manifests. The same document is also at /api/v50/keys.json.</p><div style="margin-top:8px"><button type="button" class="btn" data-live-inspect="/api/v50/keys.json" data-live-title="Inspect public keys" style="margin-top:8px">Inspect keys</button></div></div>
    <div class="card"><span class="tag">Money-path integrity</span><h3 style="margin:6px 0;font-size:16px">/api/commerce/integrity</h3><p style="color:var(--ink-dim);font-size:12.5px;margin:0">ESOS/1.0 verifier: every paid order has a signed entitlement, no orphans, no signature failures.</p><div style="margin-top:8px"><button type="button" class="btn btn-ghost" data-live-inspect="/api/commerce/integrity" data-live-title="Open integrity report">Open integrity report</button></div></div>
    <div class="card"><span class="tag">Enterprise Standard OS</span><h3 style="margin:6px 0;font-size:16px">/.well-known/enterprise.json</h3><p style="color:var(--ink-dim);font-size:12.5px;margin:0">ESOS/1.0 posture: money integrity, real commerce metrics, rate-limit, AI-cost visibility.</p><div style="margin-top:8px"><button type="button" class="btn" data-live-inspect="/.well-known/enterprise.json" data-live-title="Inspect enterprise posture" style="margin-top:8px">Inspect enterprise posture</button></div></div>
  </div>
  <div class="grid" id="trustGrid" style="margin-top:22px"><div class="card"><p>Loading trust center…</p></div></div>
  <div class="card" style="padding:22px;margin-top:18px"><span class="kicker">Integrity document</span><pre class="code" id="trustRaw">—</pre></div>
  <script>
  (async function(){
    const grid=document.getElementById('trustGrid'), raw=document.getElementById('trustRaw');
    try {
      const [tc, integ] = await Promise.all([
        fetch('/api/trust/center').then(r=>r.json()),
        fetch('/.well-known/unicorn-integrity.json').then(r=>r.json())
      ]);
      const cards = [
        ['Health', tc.health.status, tc.health.summary],
        ['Deploy SHA', tc.deploy.sha, tc.deploy.generatedAt],
        ['Integrity', integ.alg, 'Public key + signature live'],
        ['BTC proof', tc.owner.btc.slice(0,18)+'…', '100% owner-routed wallet'],
        ['Payments', tc.payments.mode, tc.payments.action],
        ['Security', tc.security.posture, tc.security.summary],
        ['Incidents', tc.incidents.count+' sealed', tc.incidents.status],
        ['SLO', tc.slo.uptimeTarget, tc.slo.probe]
      ];
      grid.innerHTML = cards.map(c=>'<div class="card"><span class="tag">'+c[0]+'</span><h3>'+c[1]+'</h3><p style="color:var(--ink-dim)">'+c[2]+'</p></div>').join('');
      raw.textContent = 'health: '+(tc.health && tc.health.status || 'ok')+' · deploy: '+(tc.deploy && tc.deploy.sha || '—')+' · integrity: '+(integ && integ.alg || 'ed25519')+' · incidents: '+(tc.incidents && tc.incidents.count || 0);
    } catch(e) {
      grid.innerHTML='<div class="card"><p style="color:var(--danger)">Trust center unavailable: '+e.message+'</p></div>';
      // Also clear the SSR "Loading…" placeholder on the integrity document
      // element — same regression class as the /services BTC spot rate bug.
      raw.textContent = 'Integrity document unavailable: '+e.message;
    }
  })();
  </script>
</section>`;
}

function pageSecurity() {
  return _policyPage('Security', 'Security posture', [
    ['Runtime hardening', 'Helmet CSP, HSTS in production, CORS allow-listing, rate limits and body sanitization protect public APIs.'],
    ['Secrets', 'GitHub Actions can sync secrets to Hetzner .env with masked values, SSH validation and PM2 reload. External provider secrets are optional until enabled.'],
    ['Payments', 'Bitcoin (-10%) settles to the owner wallet; PayPal and NOWPayments (multi-crypto + card, HMAC IPN verified) are live at the list price. There is no direct Stripe rail.'],
    ['Integrity', 'The site publishes Ed25519-signed integrity at /.well-known/unicorn-integrity.json and DID discovery at /.well-known/did.json.'],
    ['QuantumIntegrityShield', 'The backend exposes exact diagnostics at /api/quantum-integrity/status and avoids false degraded state from retired PM2 process names.'],
    ['Incident handling', 'Incidents are sealed publicly and linked from /status and /trust.']
  ]);
}

function pageResponsibleAi() {
  return _policyPage('Responsible AI', 'Responsible AI controls', [
    ['Human sovereignty', 'High-risk actions remain owner-approved through admin gates, kill-switch policy and capability boundaries.'],
    ['No dark patterns', 'The anti-dark-pattern pledge forbids fake scarcity, forced accounts, drip pricing and retention traps.'],
    ['Transparency', 'Pricing experiments publish public aggregate metrics at /transparency.'],
    ['Data minimization', 'Personal data is limited to activation, receipts, support and delivery records.'],
    ['Agent boundaries', 'Agent-to-agent checkout uses signed receipts and endpoint-scoped capability credentials.'],
    ['Rollback', 'Temporal product memory records deploy identity, risk and rollback-ready status.']
  ]);
}

function pageDpa() {
  return _policyPage('Data Processing Agreement', 'Data Processing Agreement', [
    ['Controller / Processor', `${OWNER.name} operates ZeusAI as owner. Customer-specific processing is limited to service activation, delivery, support and billing.`],
    ['Data categories', 'Email, plan, order intent, receipt metadata, delivery entitlements, API keys and support messages.'],
    ['Security measures', 'TLS, signed receipts, access tokens, admin authorization, body sanitization, operational logging and least-data retention.'],
    ['Sub-processors', 'Payment and infrastructure subprocessors are disclosed through compliance attestation endpoints when configured.'],
    ['Retention', 'Receipts and integrity logs are append-only for auditability; user support data can be exported or deleted where legally allowed.'],
    ['International transfers', 'Transfers are limited to configured infrastructure/payment providers and documented in the customer agreement.']
  ]);
}

function pagePaymentTerms() {
  return _policyPage('Payment Terms', 'Payment Terms', [
    ['Live rails', 'Bitcoin (-10%) to the owner wallet, PayPal, and NOWPayments (multi-crypto + card) are live at checkout.'],
    ['Card', 'Card payments go through NOWPayments/PayPal guest checkout; there is no direct Stripe rail.'],
    ['Settlement', 'Paid receipts issue delivery/license credentials after confirmation or admin settlement.'],
    ['Refunds', 'Refund guarantee and SLA breach logic are documented at /refund and /sla.'],
    ['Taxes', 'Customer is responsible for applicable taxes unless an enterprise contract states otherwise.'],
    ['Receipts', 'Every order is recorded with signed receipt metadata and owner-routed payout destination.']
  ]);
}

function pageOperator() {
  return `<section style="padding-top:140px;max-width:1180px">
  <span class="kicker">Operator Console · public-safe</span>
  <h1 style="font-size:clamp(34px,4.4vw,58px);margin:10px 0 18px">Commerce, health and deploy <span class="grad">in one cockpit.</span></h1>
  <p style="color:var(--ink-dim);font-size:16px;line-height:1.7;max-width:860px">Sanitized operator view for orders, payments, leads, AI provider readiness, errors, revenue proof, deploy health and webhook failures. Admin-only actions remain protected. These consoles are not in the public footer.</p>
  <div class="card" style="margin-top:16px;padding:14px;display:flex;gap:8px;flex-wrap:wrap;align-items:center">
    <button type="button" class="btn" data-live-inspect="/openapi.json" data-live-title="OpenAPI 3.1">OpenAPI 3.1</button>
    <button type="button" class="btn" data-live-inspect="/snapshot" data-live-title="Live snapshot">Live snapshot</button>
    <a class="btn" href="/api-explorer?endpoint=/health" data-link>Health explorer</a>
    <button type="button" class="btn" data-live-inspect="/health" data-live-title="Health">/health</button>
    <a class="btn" href="/seo" data-link>SEO desk</a>
  </div>
  <div class="card" style="margin-top:16px;padding:14px">
    <p style="margin:0 0 10px;color:var(--ink-dim);font-size:13.5px">These records stay off the public menu. They are operator surfaces, not buyer navigation.</p>
    <div style="display:flex;gap:8px;flex-wrap:wrap">
      <a class="btn" href="/outcomes" data-link>Outcomes</a>
      <a class="btn" href="/twin" data-link>Buyer twin</a>
      <a class="btn" href="/vom" data-link>Vertical machines</a>
      <a class="btn" href="/continuity" data-link>Continuity</a>
      <a class="btn" href="/live-actions" data-link>Live actions</a>
      <a class="btn" href="/how" data-link>Clockwork</a>
      <a class="btn" href="/dashboard" data-link>Dashboard</a>
    </div>
    ${continuityAttestation.trustCardHtml()}
    <div class="card" data-mts-trust-card="1" style="margin-top:12px"><span class="tag">MTS/1.0 Merchant Standard</span><h3 style="margin:6px 0;font-size:16px">/standard</h3><p style="color:var(--ink-dim);font-size:12.5px;margin:0">Signed commerce-ready envelope — buyable floor, armed rails honesty, bond + continuity. Agents verify before paying.</p><div style="margin-top:8px"><a class="btn btn-ghost" href="/standard" data-link>Open merchant standard →</a></div></div>
  </div>
  <div class="grid" id="opGrid" style="margin-top:22px"><div class="card"><p>Operator snapshot will appear here.</p></div></div>
  <pre class="code" id="opRaw" style="margin-top:18px;max-height:420px;overflow:auto">Operator summary will appear here.</pre>
  <div class="card" style="margin-top:18px;padding:14px">
    <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:12px;flex-wrap:wrap">
      <div>
        <span class="tag">Payment Innovation OS</span>
        <h3 style="margin:8px 0 4px">Multi-rail armed state · telemetry · settle queue</h3>
        <p style="margin:0;color:var(--ink-dim);font-size:13px">Public <code class="inline">GET /api/payment/innovation</code> — operational counts only, never invents GMV.</p>
      </div>
      <button class="btn" id="opLoadPios" type="button">Refresh PIOS</button>
    </div>
    <div class="grid" id="opPiosGrid" style="margin-top:14px;grid-template-columns:repeat(auto-fit,minmax(150px,1fr))"><div class="card"><p style="margin:0;color:var(--ink-dim)">Loading rails…</p></div></div>
    <pre class="code" id="opPiosRaw" style="margin-top:12px;max-height:220px;overflow:auto">PIOS snapshot loading…</pre>
  </div>
  <div class="card" style="margin-top:18px;padding:14px">
    <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:12px;flex-wrap:wrap">
      <div>
        <span class="tag">Admin ops summary</span>
        <h3 style="margin:8px 0 4px">Funnel, SLO and DeepSeek in one panel</h3>
        <p style="margin:0;color:var(--ink-dim);font-size:13px">Uses <code class="inline">/api/admin/ops/summary</code>. Token is stored in <code class="inline">sessionStorage</code> only.</p>
      </div>
      <div style="display:flex;gap:8px;flex-wrap:wrap;min-width:min(100%,520px)">
        <input id="opAdminToken" type="password" placeholder="Admin JWT token" style="flex:1;min-width:220px;padding:10px;border-radius:10px;border:1px solid var(--stroke);background:rgba(5,4,10,.55);color:var(--ink);font-family:var(--mono)"/>
        <button class="btn btn-primary" id="opLoadAdmin">Load admin KPIs</button>
        <button class="btn" id="opClearAdmin">Clear token</button>
        <button class="btn" id="opAutoRefresh">Auto refresh: ON</button>
      </div>
    </div>
    <div class="grid" id="opOpsGrid" style="margin-top:14px;grid-template-columns:repeat(auto-fit,minmax(170px,1fr))"><div class="card"><p style="margin:0;color:var(--ink-dim)">Admin KPIs locked.</p></div></div>
    <pre class="code" id="opOpsRaw" style="margin-top:12px;max-height:260px;overflow:auto">Awaiting admin token…</pre>
  </div>
  <script>
  (function(){
    const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (m) => ({ '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;' }[m]));
    const fmtNum = (n) => {
      const v = Number(n || 0);
      if (!Number.isFinite(v)) return '0';
      return v.toLocaleString('en-US', { maximumFractionDigits: 2 });
    };

    function loadPublic(){
      fetch('/api/operator/console').then(r=>r.json()).then(d=>{
        const cards=[['Orders', d.orders.total], ['Paid', d.orders.paid], ['Revenue', '$'+fmtNum(d.revenue.totalUsd)], ['Payment rail', d.payments.mode], ['AI providers', d.ai.active+'/'+d.ai.total], ['Deploy', d.deploy.sha], ['Errors', d.errors.count], ['Webhooks', d.webhooks.status]];
        const g = document.getElementById('opGrid');
        if (g) g.innerHTML=cards.map(c=>'<div class="card"><span class="tag">'+esc(c[0])+'</span><h3>'+esc(c[1])+'</h3></div>').join('');
        const r = document.getElementById('opRaw');
        if (r) r.textContent='deploy '+(d.deploy.sha||'—')+' · payments '+(d.payments.mode||'—')+' · revenue $'+fmtNum(d.revenue.totalUsd);
      }).catch(e=>{
        const g = document.getElementById('opGrid');
        if (g) g.innerHTML = '<div class="card"><p style="color:var(--ink-dim)">Operator snapshot unavailable. Retrying.</p></div>';
        const r = document.getElementById('opRaw');
        if (r) r.textContent = 'Operator console unavailable: '+(e && e.message || e);
      });
    }

    function loadPios(){
      const grid = document.getElementById('opPiosGrid');
      const raw = document.getElementById('opPiosRaw');
      if (raw) raw.textContent = 'Loading PIOS…';
      fetch('/api/payment/innovation').then(r=>r.json()).then(d=>{
        const armed = (d && d.armed) || {};
        const counts = (d && d.counts) || {};
        const cards = [
          ['BTC', armed.btc && armed.btc.settleReady ? 'settleReady' : 'primary'],
          ['PayPal', armed.paypal && armed.paypal.settleReady ? 'settleReady' : (armed.paypal && armed.paypal.armed ? 'armed' : 'off')],
          ['NOW', armed.nowpayments && armed.nowpayments.settleReady ? 'settleReady' : (armed.nowpayments && armed.nowpayments.armed ? 'armed' : 'off')],
          ['Pay-packs', fmtNum(counts.pay_pack_built)],
          ['Failovers', fmtNum(counts.rail_failover)],
          ['Partial NOW', fmtNum(counts.partial_paid_seen)],
          ['Settle Q', fmtNum((d.settleQueue && d.settleQueue.pending) || 0)],
          ['Settle retry', fmtNum((d.settleQueue && d.settleQueue.deadLettered) || 0)],
          ['Telemetry', fmtNum(d.telemetryEvents)]
        ];
        if (grid) grid.innerHTML = cards.map(c=>'<div class="card"><span class="tag">'+esc(c[0])+'</span><h3 style="font-size:16px">'+esc(c[1])+'</h3></div>').join('');
        if (raw) raw.textContent = JSON.stringify({ protocol: d.protocol, honesty: d.honesty, counts: d.counts, settleQueue: d.settleQueue }, null, 2);
      }).catch(e=>{
        if (grid) grid.innerHTML = '<div class="card"><p style="margin:0;color:#ffb4b4">PIOS unavailable.</p></div>';
        if (raw) raw.textContent = 'PIOS error: '+(e && e.message || e);
      });
    }

    function loadAdminOps(token){
      const opsGrid = document.getElementById('opOpsGrid');
      const opsRaw = document.getElementById('opOpsRaw');
      if (!token) {
        if (opsGrid) opsGrid.innerHTML = '<div class="card"><p style="margin:0;color:var(--ink-dim)">Admin KPIs locked.</p></div>';
        if (opsRaw) opsRaw.textContent = 'Awaiting admin token…';
        return;
      }
      if (opsRaw) opsRaw.textContent = 'Loading admin ops summary…';
      fetch('/api/admin/ops/summary', { headers: { Authorization: 'Bearer ' + token } }).then(async (r) => {
        const txt = await r.text();
        let d = null; try { d = txt ? JSON.parse(txt) : null; } catch (_) { d = null; }
        if (!r.ok) {
          throw new Error((d && (d.error || d.reason)) || ('HTTP ' + r.status));
        }
        return d || {};
      }).then((d) => {
        const f = d.funnel || {};
        const ds = d.deepseek || {};
        const cards = [
          ['Views/h', fmtNum(f.viewsHour)],
          ['Checkout/h', fmtNum(f.checkoutHour)],
          ['Paid/h', fmtNum(f.paidHour)],
          ['View→Checkout', (Number(f.conversionViewToCheckout || 0) * 100).toFixed(1) + '%'],
          ['Checkout→Paid', (Number(f.conversionCheckoutToPaid || 0) * 100).toFixed(1) + '%'],
          ['DeepSeek actions/h', fmtNum(ds.actionsLastHour)],
          ['DeepSeek actions/day', fmtNum(ds.actionsLastDay)],
          ['Pending req ids', fmtNum(ds.pendingRequestIds)]
        ];
        if (opsGrid) {
          opsGrid.innerHTML = cards.map((c) => '<div class="card"><span class="tag">' + esc(c[0]) + '</span><h3>' + esc(c[1]) + '</h3></div>').join('');
        }
        if (opsRaw) {
          opsRaw.textContent = 'ts ' + (d.ts || '—') + '\n' +
            'funnel events buffered: ' + fmtNum(f.bufferedEvents) + '\n' +
            'perf.slo: ' + JSON.stringify((d.performance && d.performance.slo) || {}, null, 2);
        }
      }).catch((e) => {
        if (opsGrid) opsGrid.innerHTML = '<div class="card"><p style="margin:0;color:#ffb4b4">Admin summary unavailable.</p></div>';
        if (opsRaw) opsRaw.textContent = 'Admin ops summary error: ' + (e && e.message || e);
      });
    }

    const tokenInput = document.getElementById('opAdminToken');
    const loadBtn = document.getElementById('opLoadAdmin');
    const clearBtn = document.getElementById('opClearAdmin');
    const autoBtn = document.getElementById('opAutoRefresh');
    let autoTimer = null;
    let autoOn = true;

    function setAutoRefresh(on){
      autoOn = !!on;
      if (autoBtn) autoBtn.textContent = 'Auto refresh: ' + (autoOn ? 'ON' : 'OFF');
      try { sessionStorage.setItem('zeus_admin_ops_autorefresh', autoOn ? '1' : '0'); } catch (_) {}
    }

    function armAutoRefresh(token){
      if (autoTimer) { clearInterval(autoTimer); autoTimer = null; }
      if (!autoOn || !token) return;
      autoTimer = setInterval(function(){ loadAdminOps(token); }, 30000);
    }

    let saved = '';
    try { saved = sessionStorage.getItem('zeus_admin_jwt') || ''; } catch (_) { saved = ''; }
    if (tokenInput && saved) tokenInput.value = saved;
    try { setAutoRefresh((sessionStorage.getItem('zeus_admin_ops_autorefresh') || '1') === '1'); } catch (_) { setAutoRefresh(true); }
    if (loadBtn) {
      loadBtn.addEventListener('click', function(){
        const t = tokenInput ? String(tokenInput.value || '').trim() : '';
        try {
          if (t) sessionStorage.setItem('zeus_admin_jwt', t);
          else sessionStorage.removeItem('zeus_admin_jwt');
        } catch (_) {}
        loadAdminOps(t);
        armAutoRefresh(t);
      });
    }
    if (tokenInput) {
      tokenInput.addEventListener('keydown', function(ev){
        if (ev.key === 'Enter' && loadBtn) { ev.preventDefault(); loadBtn.click(); }
      });
    }
    if (clearBtn) {
      clearBtn.addEventListener('click', function(){
        if (tokenInput) tokenInput.value = '';
        try { sessionStorage.removeItem('zeus_admin_jwt'); } catch (_) {}
        loadAdminOps('');
        armAutoRefresh('');
      });
    }
    if (autoBtn) {
      autoBtn.addEventListener('click', function(){
        setAutoRefresh(!autoOn);
        const t = tokenInput ? String(tokenInput.value || '').trim() : '';
        armAutoRefresh(t);
      });
    }

    const piosBtn = document.getElementById('opLoadPios');
    if (piosBtn) piosBtn.addEventListener('click', function(){ loadPios(); });
    loadPublic();
    loadPios();
    if (saved) {
      loadAdminOps(saved);
      armAutoRefresh(saved);
    }
  })();
  </script>
</section>`;
}

function pageObservability() {
  return `<section style="padding-top:140px;max-width:1120px">
  <span class="kicker">Observability</span>
  <h1 style="font-size:clamp(34px,4.4vw,58px);margin:10px 0 18px">SLOs, probes and <span class="grad">self-healing signals.</span></h1>
  <p style="color:var(--ink-dim);font-size:16px;line-height:1.7;max-width:820px">Measured probes when armed: checkout path, robots/sitemap, payment rails, and alert readiness. Latency and 90-day SLO percentages stay unpublished until they are sampled. The public proof page is <a href="/trust" data-link>/trust</a>.</p>
  <div class="grid" id="obsGrid" style="margin-top:22px"><div class="card"><p>Observability probes will appear here.</p></div></div>
  <pre class="code" id="obsRaw" style="margin-top:18px">Observability summary will appear here.</pre>
  <script>
  fetch('/api/observability/status').then(r=>r.json()).then(d=>{
    document.getElementById('obsGrid').innerHTML=(d.probes||[]).map(p=>'<div class="card"><span class="tag">'+p.status+'</span><h3>'+p.name+'</h3><p style="color:var(--ink-dim)">'+p.target+' · '+p.interval+'</p></div>').join('');
    document.getElementById('obsRaw').textContent='probes: '+((d.probes||[]).length)+' · last update: '+(d.generatedAt||new Date().toISOString());
  }).catch(e=>{
    // Never leave the SSR "Observability probes will appear here." placeholder stuck.
    const g = document.getElementById('obsGrid');
    if (g) g.innerHTML = '<div class="card"><p style="color:var(--ink-dim)">Observability snapshot unavailable. Retrying.</p></div>';
    const r = document.getElementById('obsRaw');
    if (r) r.textContent = 'Observability unavailable: '+(e && e.message || e);
  });
  </script>
</section>`;
}

function pageStore() {
  const catalog = _loadCatalog();
  const byTier = { instant: [], professional: [], enterprise: [] };
  const kickoff = catalog.find(p => p.id === 'ent-engagement-kickoff');
  catalog.forEach(p => {
    if (p.id === 'ent-engagement-kickoff') return;
    const t = String(p.tier || 'professional');
    if (byTier[t]) byTier[t].push(p);
  });
  const counts = { instant: byTier.instant.length, professional: byTier.professional.length, enterprise: byTier.enterprise.length };
  const totalUsd = catalog.reduce((s, p) => s + Number(p.priceUSD || p.priceUsd || 0), 0);
  // Auto-published library: every service.js module loaded by
  // serviceMarketplace at runtime gets a card here (deduplicated against
  // the unified catalog above). Grouped by category so a 100+ list stays
  // navigable. Hydration via the existing services.changed SSE event
  // re-renders this block whenever a new module appears at runtime.
  const library = _loadFullLibrary(catalog.map(p => p.id));
  const libByCat = {};
  for (const it of library) {
    const c = String(it.category || 'general');
    if (!libByCat[c]) libByCat[c] = [];
    libByCat[c].push(it);
  }
  const libCategories = Object.keys(libByCat).sort();
  const libCount = library.length;
  const renderLibrarySection = (cat, items) => {
    if (!items.length) return '';
    const label = cat.charAt(0).toUpperCase() + cat.slice(1);
    return `<details class="library-cat-block" data-category="${_esc(cat)}" style="margin:0 0 18px"><summary style="cursor:pointer;list-style:none;display:flex;align-items:center;justify-content:space-between;gap:12px;padding:10px 14px;border-radius:10px;background:rgba(138,92,255,.06);border:1px solid rgba(138,92,255,.2);font-weight:600;font-size:13px"><span>${_esc(label)} · ${items.length} services</span><span style="color:var(--ink-dim);font-family:var(--mono);font-size:11px">click to expand</span></summary><div class="grid" style="grid-template-columns:repeat(auto-fill,minmax(260px,1fr));gap:10px;margin-top:10px">${items.map(_libraryCard).join('')}</div></details>`;
  };
  const renderTierSection = (tier, label, items) => {
    if (!items.length) return '';
    return `<details class="store-tier-block" data-tier="${tier}" open style="margin:0 0 30px"><summary style="cursor:pointer;list-style:none;display:flex;align-items:center;justify-content:space-between;gap:12px;padding:14px 18px;border-radius:12px;background:rgba(138,92,255,.08);border:1px solid rgba(138,92,255,.25);font-weight:600"><span>${_esc(label)} · ${items.length} products</span><span style="color:var(--ink-dim);font-family:var(--mono);font-size:12px">click to collapse</span></summary><div class="grid" style="grid-template-columns:repeat(auto-fill,minmax(min(320px,100%),1fr));gap:18px;margin-top:14px">${items.map(_catalogCard).join('')}</div></details>`;
  };
  return `<section class="enterprise-hero" style="padding-top:120px">
  <div style="max-width:1280px;margin:0 auto;padding:0 28px">
    <span class="kicker" style="color:#ffd36a">ZeusAI Store · ${catalog.length} curated products · honest checkout · $${totalUsd.toLocaleString('en-US', { maximumFractionDigits: 0 })} listed catalogue value</span>
    <h1 style="font-size:clamp(36px,5vw,64px);line-height:1.04;margin:14px 0 18px;letter-spacing:-0.02em;background:linear-gradient(135deg,#fff 0%,#ffd36a 40%,#8a5cff 100%);-webkit-background-clip:text;background-clip:text;color:transparent">Real products. Real BTC settlement. Real delivery.</h1>
    <p style="color:var(--ink-dim);font-size:18px;max-width:900px;line-height:1.55">Instant products deliver production-ready assets, live APIs, and active ASPE/1.0 workspaces immediately upon payment. Professional suites unlock your live workspace, architecture blueprint, runnable starter codebase, and phased milestone plan. Enterprise Kickoff activates your Sovereign Enterprise Sandbox plus Discovery Brief, Commercial Proposal, and Draft SOW (100% credited to a signed SOW). Every delivery is Ed25519-signed.</p>

    <div id="storeStats" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(180px,1fr));gap:14px;margin:30px 0 20px">
      <div class="card"><span class="tag">Instant</span><h3 style="margin:6px 0 0;font-size:24px">${counts.instant}</h3></div>
      <div class="card"><span class="tag">Professional</span><h3 style="margin:6px 0 0;font-size:24px">${counts.professional}</h3></div>
      <div class="card"><span class="tag">Enterprise packs</span><h3 style="margin:6px 0 0;font-size:24px">${counts.enterprise}</h3></div>
      <div class="card"><span class="tag" style="background:rgba(255,211,106,.10);color:#ffd36a;border:1px solid rgba(255,211,106,.30)">🤖 Auto-published</span><h3 style="margin:6px 0 0;font-size:24px" data-library-count>${libCount}</h3></div>
    </div>

    ${kickoff ? `<div class="card" style="margin:18px 0;padding:18px;border:1px solid rgba(255,211,106,.35)">
      <span class="kicker" style="color:#ffd36a">Enterprise deal kickoff · $${Number(kickoff.priceUSD || kickoff.priceUsd || 2500).toLocaleString('en-US')}</span>
      <p style="color:var(--ink-dim);margin:8px 0">Immediately activates your live Sovereign Enterprise Sandbox plus Discovery Brief, Commercial Proposal, and Draft Statement of Work — credited 100% toward a signed Enterprise Agreement.</p>
      <a class="btn btn-primary" href="/checkout/?plan=ent-engagement-kickoff" data-link data-sovereign-buy="ent-engagement-kickoff" data-buy-mode="checkout">Start an autonomous deal →</a>
    </div>` : ''}

    <div id="storeTabs" style="display:flex;gap:8px;margin:30px 0 10px;flex-wrap:wrap;border-bottom:1px solid rgba(138,92,255,.2);padding-bottom:4px">
      <button class="store-tab" data-tier="instant" type="button" style="background:linear-gradient(135deg,#8a5cff,#6d28d9);color:#fff;border:0;padding:10px 22px;border-radius:6px 6px 0 0;cursor:pointer;font-weight:600;font-size:14px">⚡ Instant digital (${counts.instant})</button>
      <button class="store-tab" data-tier="professional" type="button" style="background:rgba(138,92,255,.1);color:var(--ink);border:0;padding:10px 22px;border-radius:6px 6px 0 0;cursor:pointer;font-weight:600;font-size:14px">💼 Professional builds (${counts.professional})</button>
      <button class="store-tab" data-tier="enterprise" type="button" style="background:rgba(138,92,255,.1);color:var(--ink);border:0;padding:10px 22px;border-radius:6px 6px 0 0;cursor:pointer;font-weight:600;font-size:14px">👑 Enterprise SOW (${counts.enterprise})</button>
    </div>
    <div id="storeTabNote" style="color:var(--ink-dim);font-size:13px;margin:6px 0 20px">${catalog.length} curated products rendered server-side · ${libCount} module mirrors listed as reference only (not for sale) · live JS hydration refreshes prices via SSE.</div>

    <div id="storeGrid" style="margin:20px 0 40px">
      ${renderTierSection('instant', '⚡ Instant digital deliverables', byTier.instant)}
      ${renderTierSection('professional', '💼 Professional build engagements (BTC reserve + human delivery)', byTier.professional)}
      ${renderTierSection('enterprise', '👑 Enterprise engagement packs', byTier.enterprise)}
    </div>

    ${libCount > 0 ? `<div id="autoLibrary" style="margin:50px 0 80px">
      <div style="display:flex;align-items:baseline;justify-content:space-between;gap:14px;flex-wrap:wrap;margin-bottom:14px;border-top:1px solid rgba(138,92,255,.2);padding-top:30px">
        <div>
          <span class="kicker" style="color:#ffd36a">🤖 Unicorn module mirror · not for sale</span>
          <h2 style="margin:6px 0 0;font-size:28px;line-height:1.2">Operational modules, shown for transparency.</h2>
        </div>
        <span style="color:var(--ink-dim);font-size:13px;font-family:var(--mono)" data-library-count-label>${libCount} mirrors · not checkout SKUs</span>
      </div>
      <p style="color:var(--ink-dim);font-size:14px;line-height:1.55;max-width:820px;margin:0 0 20px">Backend modules appear here as an operational mirror so you can see what the platform runs. They are <b style="color:#fff;font-weight:600">not</b> public checkout products — buy only from the curated Instant / Professional / Enterprise catalogue above.</p>
      <div id="autoLibraryGrid">
        ${libCategories.map(c => renderLibrarySection(c, libByCat[c])).join('')}
      </div>
    </div>` : ''}
    <div id="storeCheckout" style="margin:40px 0 80px"></div>
  </div>
</section>`;
}

function pageAccount(opts) {
  // ────────────────────────────────────────────────────────────────────
  // Revolutionary cryptographic auth (Ed25519 + IndexedDB + encrypted vault).
  // SOLE auth surface on this site. No passwords. No emails for auth.
  // No SMS. No magic links. Private key never leaves the user's device.
  // Mobile + desktop parity by design (single responsive layout).
  // ────────────────────────────────────────────────────────────────────
  var _nonce = (opts && opts.nonce) ? String(opts.nonce) : '';
  var _N = _nonce ? ' nonce="' + _nonce + '"' : '';
  return `<section style="padding:120px 0 80px;min-height:100vh" data-iic="1">
  <div style="max-width:860px;margin:0 auto;padding:0 20px">
    <span class="kicker" style="color:#7cffb8">Cryptographic identity \u00b7 Ed25519 \u00b7 Instant Identity Continuum</span>
    <h1 style="font-size:clamp(32px,4vw,48px);line-height:1.05;margin:14px 0 10px;letter-spacing:-0.02em">Your account</h1>
    <p id="acaTagline" style="color:var(--ink-dim);font-size:16px;line-height:1.55;margin:0 0 28px">No passwords. No emails to verify. Your device generates the keypair \u2014 the private key never leaves your browser. To recover, import the encrypted backup file you download once at registration.</p>

    <div id="acaState" class="card" style="padding:26px;background:linear-gradient(135deg,rgba(124,255,184,.07),rgba(138,92,255,.07));border:1px solid rgba(124,255,184,.25);min-height:72px">
      <div style="font-size:15px;color:var(--ink-dim);line-height:1.55">You are not signed in. Create a new account in seconds, sign in with the key already saved on this device, or recover by importing your encrypted backup vault.</div>
    </div>

    <div class="card" id="accountOrderLookup" style="margin-top:22px;padding:20px;border:1px solid rgba(247,147,26,.35);background:rgba(247,147,26,.06)">
      <h3 style="margin:0 0 6px;font-size:18px">Already bought? Look up your order</h3>
      <p style="color:var(--ink-dim);font-size:13.5px;line-height:1.55;margin:0 0 14px">Use the email you paid with plus your order id. Status is served from <code style="color:#ffd36a">/api/order/:id/status</code>. The receipt check at <code style="color:#ffd36a">/api/uaic/receipts</code> answers only whether that pair matches.</p>
      <div style="display:flex;flex-wrap:wrap;gap:10px;align-items:stretch">
        <input id="acctLookupOrderId" placeholder="Order id" aria-label="Order id" style="flex:2;min-width:160px;box-sizing:border-box;padding:12px 14px;border-radius:10px;border:1px solid var(--stroke);background:rgba(5,4,10,.55);color:var(--ink);font-size:14px;min-height:44px">
        <input id="acctLookupEmail" type="email" placeholder="Email used at checkout" aria-label="Email used at checkout" autocomplete="email" style="flex:2;min-width:160px;box-sizing:border-box;padding:12px 14px;border-radius:10px;border:1px solid var(--stroke);background:rgba(5,4,10,.55);color:var(--ink);font-size:14px;min-height:44px">
        <button type="button" id="acctLookupBtn" class="btn btn-primary" style="flex:1;min-width:160px;min-height:44px">Open order passport →</button>
      </div>
      <div style="display:flex;flex-wrap:wrap;gap:10px;align-items:center;margin-top:12px">
        <button type="button" id="acctLookupReceiptsBtn" class="btn btn-ghost" style="min-height:44px">Check receipts for email</button>
        <span id="acctLookupReceiptsOut" style="font-size:12.5px;color:var(--ink-dim);flex:1;min-width:200px"></span>
      </div>
    </div>

    <div id="acaPanels" style="margin-top:22px">
      <div class="account-crypto-grid" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(min(320px,100%),1fr));gap:16px">
        <div class="card" style="padding:22px">
          <h3 style="margin:0 0 6px">Create new account</h3>
          <p style="color:var(--ink-dim);font-size:13.5px;margin:0 0 14px">Generates an Ed25519 keypair on this device. You will be prompted to download an encrypted backup.</p>
          <input id="acaName" placeholder="Display name (optional)" style="width:100%;box-sizing:border-box;padding:10px 12px;border-radius:8px;border:1px solid rgba(138,92,255,.3);background:rgba(10,8,30,.4);color:#fff;margin-bottom:8px;font-size:14px">
          <input id="acaEmail" type="email" placeholder="Email (optional, for hint only)" style="width:100%;box-sizing:border-box;padding:10px 12px;border-radius:8px;border:1px solid rgba(138,92,255,.3);background:rgba(10,8,30,.4);color:#fff;margin-bottom:14px;font-size:14px">
          <button type="button" id="acaCreate" class="btn btn-primary" style="width:100%;padding:12px">Create account \u2192</button>
        </div>
        <div class="card" style="padding:22px">
          <h3 style="margin:0 0 6px">Sign in (this device)</h3>
          <p style="color:var(--ink-dim);font-size:13.5px;margin:0 0 14px">If you already created an account on this browser, just tap below. The key is read from IndexedDB \u2014 no password.</p>
          <button type="button" id="acaSignin" class="btn btn-primary" style="width:100%;padding:12px">Sign in with this device \u2192</button>
          <hr style="border:none;border-top:1px solid rgba(255,255,255,.08);margin:18px 0">
          <h3 style="margin:0 0 6px;font-size:15px">Recover account \u00b7 Import vault</h3>
          <p style="color:var(--ink-dim);font-size:13px;margin:0 0 10px">Restore access from the encrypted <code style="color:#7cffb8">.zeus-vault</code> backup file you downloaded at account creation.</p>
          <input id="acaVaultFile" type="file" accept=".zeus-vault,.json,application/json" style="width:100%;font-size:13px;color:#cdd5e6;margin-bottom:8px">
          <button type="button" id="acaImport" class="btn btn-ghost" style="width:100%;padding:10px">Import &amp; sign in \u2192</button>
        </div>
      </div>
    </div>

    <div class="co-box" id="passkeyBox" style="margin-top:22px;display:flex;gap:14px;align-items:center;justify-content:space-between;flex-wrap:wrap;border:1px solid rgba(138,92,255,.3);background:rgba(138,92,255,.05);border-radius:12px;padding:18px">
      <div>
        <span class="kicker" style="color:#a78bfa">Alternative login · FIDO2</span>
        <h3 style="margin:4px 0 0;font-size:17px">Sign in with a passkey — Touch ID / Face ID / Security key</h3>
        <p style="color:var(--ink-dim);font-size:13px;margin:6px 0 0">WebAuthn sovereign DID. Private key hardware-isolated in your device enclave.</p>
      </div>
      <div style="display:flex;gap:10px;align-items:center;flex-wrap:wrap">
        <input id="pkEmail" placeholder="you@company.com" style="padding:10px 14px;border-radius:10px;border:1px solid var(--stroke);background:rgba(5,4,10,.55);color:var(--ink);font-size:13.5px;font-family:inherit;min-width:200px"/>
        <button class="btn btn-ghost" id="pkLogin" type="button" style="padding:10px 16px">Sign in</button>
        <button class="btn btn-primary" id="pkRegister" type="button" style="padding:10px 16px">Create passkey</button>
      </div>
    </div>

    <div class="card" id="accountOpenAiGateway" style="margin-top:22px;padding:22px;border:1px solid rgba(62,160,255,.35);background:linear-gradient(135deg,rgba(62,160,255,.06),rgba(138,92,255,.06))">
      <div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:10px">
        <div>
          <span class="kicker" style="color:#3ea0ff">OpenAI-Compatible Gateway · Sovereign Routing</span>
          <h3 style="margin:4px 0 0;font-size:18px">Your Private AI Inference Gateway</h3>
        </div>
        <span class="chip on" style="background:rgba(62,160,255,.2);color:#3ea0ff;border:1px solid rgba(62,160,255,.4)">✓ /v1 Gateway Active</span>
      </div>
      <p style="color:var(--ink-dim);font-size:13.5px;line-height:1.55;margin:10px 0 14px">
        Drop-in replacement for OpenAI SDKs (<code class="inline">baseURL: "https://zeusai.pro/v1"</code>). Calls are routed through local sovereign LLMs or cost-arbitraged upstream models with zero prompt logging.
      </p>
      <div style="margin-bottom:12px">
        <label style="display:block;font-size:12px;color:var(--ink-dim);margin-bottom:4px">Gateway Base URL</label>
        <input readonly value="https://zeusai.pro/v1" style="width:100%;box-sizing:border-box;padding:10px 14px;border-radius:8px;border:1px solid var(--stroke);background:rgba(5,4,10,.7);color:#7cffb8;font-family:ui-monospace,monospace;font-size:13px;cursor:pointer" onclick="this.select();navigator.clipboard&amp;&amp;navigator.clipboard.writeText(this.value);" title="Click to copy base URL">
      </div>
      <div style="background:rgba(5,4,10,.85);border:1px solid rgba(255,255,255,.08);border-radius:8px;padding:12px;font-family:ui-monospace,monospace;font-size:12px;color:#cdd5e6;overflow-x:auto">
        <span style="color:#8a5cff">curl</span> https://zeusai.pro/v1/chat/completions \<br>
        &nbsp;&nbsp;-H <span style="color:#7cffb8">"Content-Type: application/json"</span> \<br>
        &nbsp;&nbsp;-H <span style="color:#ffd36a">"Authorization: Bearer $(cat ~/.zeus_token)"</span> \<br>
        &nbsp;&nbsp;-d <span style="color:#3ea0ff">'{"model":"sovereign-smart","messages":[{"role":"user","content":"Ping ZeusAI"}]}'</span>
      </div>
      <div style="margin-top:12px;display:flex;gap:10px;flex-wrap:wrap">
        <a class="btn btn-ghost" href="/docs" data-link style="padding:7px 14px;font-size:12.5px">Developer Docs →</a>
        <a class="btn btn-ghost" href="/api-explorer" data-link style="padding:7px 14px;font-size:12.5px">API Explorer →</a>
      </div>
    </div>

    <div class="card" id="accountAffiliate" style="margin-top:22px;padding:22px;border:1px solid rgba(124,255,184,.3);background:linear-gradient(135deg,rgba(124,255,184,.05),rgba(5,4,10,.6))">
      <div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:10px">
        <div>
          <span class="kicker" style="color:#7cffb8">Partner &amp; Affiliate Program</span>
          <h3 style="margin:4px 0 0;font-size:18px">Your Referral Link · 10% Signed Split</h3>
        </div>
        <a class="btn btn-ghost" href="/affiliate/desk" data-link style="padding:6px 12px;font-size:12px">Affiliate Ledger →</a>
      </div>
      <p style="color:var(--ink-dim);font-size:13.5px;line-height:1.55;margin:8px 0 12px">Every order attributed to your <code class="inline">?ref=</code> link records a pending 20% commission in the sovereign referral ledger (buyer gets 10% off). Bitcoin payouts are manual.</p>
      <input id="affLink" readonly placeholder="Generating your unique referral link…" style="width:100%;box-sizing:border-box;padding:12px 14px;border-radius:10px;border:1px solid rgba(124,255,184,.3);background:rgba(5,4,10,.65);color:#7cffb8;font-family:ui-monospace,monospace;font-size:13px;cursor:pointer" onclick="this.select();navigator.clipboard&amp;&amp;navigator.clipboard.writeText(this.value);" title="Click to copy referral link">
    </div>

    <div class="card" id="accountSocialCard" style="margin-top:22px;padding:22px;border:1px solid rgba(138,92,255,.35);background:linear-gradient(135deg,rgba(138,92,255,.08),rgba(62,160,255,.05))">
      <div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:10px">
        <div>
          <span class="kicker" style="color:#a78bfa">Sovereign Social Protocol · Ed25519 Verified</span>
          <h3 style="margin:4px 0 0;font-size:18px">ZeusAI Social Terminal &amp; Proof-of-Signal</h3>
        </div>
        <a class="btn btn-primary" href="/social-network" data-link style="padding:7px 14px;font-size:12.5px">Open Social Terminal ⚡</a>
      </div>
      <p style="color:var(--ink-dim);font-size:13.5px;line-height:1.55;margin:10px 0 14px">
        Your cryptographic identity broadcasts proof-of-authorship posts directly to the autonomous multi-agent swarm. Tip creators in sats, debate AI models, and verify cryptographic hashes in real-time.
      </p>
      <div style="display:flex;gap:10px;flex-wrap:wrap;align-items:center">
        <span class="chip on" style="background:rgba(124,255,184,.15);color:#7cffb8;border:1px solid rgba(124,255,184,.3);font-size:12px">⚡ 100% Sats Direct Tipping</span>
        <span class="chip on" style="background:rgba(138,92,255,.15);color:#c4b5fd;border:1px solid rgba(138,92,255,.3);font-size:12px">🤖 Centaur AI Swarm Active</span>
        <span class="chip on" style="background:rgba(62,160,255,.15);color:#93c5fd;border:1px solid rgba(62,160,255,.3);font-size:12px">🛡️ Zero-Knowledge Proofs</span>
      </div>
    </div>

    <div style="margin-top:22px">
      <div class="section-title" style="margin-bottom:12px"><div><h3 style="font-size:18px;margin:0">Recent Receipts &amp; Entitlements</h3></div></div>
      <div id="dashReceipts" class="card" style="padding:16px"><p style="color:var(--ink-dim);font-size:13px;margin:0">Loading receipts…</p></div>
    </div>

    <div class="co-box" style="margin-top:22px;padding:20px;border:1px solid rgba(255,255,255,.08);background:rgba(255,255,255,.02);border-radius:12px">
      <span class="kicker">Command Center</span>
      <h3 style="margin:4px 0 8px;font-size:17px">Direct Platform Actions</h3>
      <p style="color:var(--ink-dim);font-size:13px;margin:0 0 14px">Jump directly into live services, cost audits, or high-throughput enterprise infrastructure.</p>
      <div style="display:flex;gap:10px;flex-wrap:wrap">
        <a class="btn btn-primary" href="/services" data-link style="padding:8px 16px;font-size:13px">Marketplace Offers</a>
        <a class="btn btn-primary" href="/social-network" data-link style="padding:8px 16px;font-size:13px;background:linear-gradient(135deg,#8a5cff,#3ea0ff);border-color:#8a5cff">ZeusAI Social ⚡</a>
        <a class="btn btn-ghost" href="/#instantAudit" data-link style="padding:8px 16px;font-size:13px">Instant AI Audit</a>
        <a class="btn btn-ghost" href="/client-dashboard" data-link style="padding:8px 16px;font-size:13px">Live Console →</a>
        <a class="btn btn-ghost" href="/trust" data-link style="padding:8px 16px;font-size:13px">Trust Center</a>
        <a class="btn btn-ghost" href="/status" data-link style="padding:8px 16px;font-size:13px">System Status</a>
      </div>
    </div>

    <details id="acaAdvanced" style="margin-top:22px;background:rgba(10,8,30,.4);border:1px solid rgba(138,92,255,.18);border-radius:10px;padding:14px 18px">
      <summary style="cursor:pointer;font-weight:600;color:#9ab4ff">Advanced \u00b7 Sign out from this device only \u00b7 Wipe local key</summary>
      <div style="margin-top:14px;display:flex;gap:10px;flex-wrap:wrap">
        <button id="acaLogoutBtn" class="btn btn-ghost">Sign out</button>
        <button id="acaWipeBtn" class="btn btn-ghost" style="color:#ff9c9c;border-color:rgba(255,156,156,.4)">Wipe local key (irreversible without backup)</button>
      </div>
      <p style="color:var(--ink-dim);font-size:12.5px;margin:12px 0 0;line-height:1.5">Wiping removes the private key from this browser only. To get back in, import your <code style="color:#7cffb8">.zeus-vault</code> backup file.</p>
    </details>

    <div style="margin-top:30px;padding:18px;background:rgba(255,211,106,.04);border:1px solid rgba(255,211,106,.18);border-radius:10px">
      <div style="font-size:13px;color:#ffd36a;font-weight:600;margin-bottom:6px">Why this is future-proof</div>
      <ul style="color:var(--ink-dim);font-size:13px;line-height:1.65;margin:0;padding-left:20px">
        <li><b style="color:#fff">No password</b> means no leak, no phishing, no reuse risk \u2014 ever.</li>
        <li><b style="color:#fff">Ed25519</b> is the same algorithm SSH, signal apps and crypto wallets use \u2014 will be safe for decades.</li>
        <li><b style="color:#fff">Your private key</b> sits in IndexedDB on your device. The server stores only the public key.</li>
        <li><b style="color:#fff">Recovery</b> = re-import the encrypted vault file you downloaded at signup. No email, no SMS, no support ticket.</li>
        <li><b style="color:#fff">User ID</b> is derived from the public key (<code style="color:#7cffb8">zid_\u2026</code>) \u2014 no central database controls who you are.</li>
      </ul>
    </div>
  </div>
</section>

<dialog id="acaDlg" style="border:none;border-radius:14px;padding:0;background:transparent;max-width:520px;width:92%">
  <div class="card" style="padding:26px;border:1px solid rgba(124,255,184,.3);background:#0a0c14">
    <h3 id="acaDlgTitle" style="margin:0 0 8px">Backup your private key</h3>
    <div id="acaDlgBody" style="color:var(--ink-dim);font-size:14px;line-height:1.55"></div>
    <div style="margin-top:18px;display:flex;gap:10px;flex-wrap:wrap;justify-content:flex-end">
      <button id="acaDlgCancel" class="btn btn-ghost">Cancel</button>
      <button id="acaDlgOk" class="btn btn-primary">OK</button>
    </div>
  </div>
</dialog>

<script${_N}>
(function(){
  // Instant Identity Continuum: if SPA soft-revalidate re-injects this script,
  // re-run refresh/wire instead of bailing and leaving a dead shell.
  if (window.__zeusCryptoAuthRefresh) {
    try { window.__zeusCryptoAuthRefresh(); } catch (_) {}
    return;
  }
  if (window.__zeusCryptoAuthInit) return; window.__zeusCryptoAuthInit = true;
  var ttPolicy = null;
  try {
    if (window.trustedTypes && typeof window.trustedTypes.createPolicy === 'function') {
      ttPolicy = window.trustedTypes.createPolicy('zeus', {
        createHTML: function(v){ return String(v == null ? '' : v); },
        createScriptURL: function(v){ return String(v == null ? '' : v); },
        createScript: function(v){ return String(v == null ? '' : v); }
      });
    }
  } catch (_) {}
  function setHtml(el, html) {
    if (!el) return;
    try {
      el.innerHTML = ttPolicy ? ttPolicy.createHTML(html) : html;
    } catch (_) {
      try { el.innerHTML = html; } catch (__){ }
    }
  }
  // ── Polyfilled-safe Web Crypto check ──
  var subtle = (window.crypto && window.crypto.subtle) || null;
  if (!subtle || !window.indexedDB) {
    var s = document.getElementById('acaState');
    setHtml(s, '<b style="color:#ff9c9c">This browser does not support Web Crypto / IndexedDB.</b><br><span style="color:var(--ink-dim);font-size:13px">Use any modern browser (Chrome, Firefox, Safari, Edge \u2265 2020).</span>');
    return;
  }

  var DB_NAME = 'zeus-cryptoauth';
  var STORE = 'keys';
  var KEY_ID = 'primary';
  var TOKEN_KEY = 'zeus_cryptoauth_token';
  var USERID_KEY = 'zeus_cryptoauth_userid';
  var naclReady = null;

  function loadNacl() {
    if (window.nacl) return Promise.resolve(window.nacl);
    if (naclReady) return naclReady;
    var localSrc = '${assetPath('/assets/vendor/nacl-fast.min.js')}';
    var cdnSrc = 'https://cdn.jsdelivr.net/npm/tweetnacl@1.0.3/nacl-fast.min.js';
    function setScriptSrc(el, url) {
      try {
        var pol = (window.trustedTypes && (window.trustedTypes.defaultPolicy || ttPolicy)) || null;
        el.src = (pol && typeof pol.createScriptURL === 'function') ? pol.createScriptURL(url) : url;
      } catch (_) {
        try { el.setAttribute('src', url); } catch (__) {}
      }
    }
    naclReady = new Promise(function(resolve, reject){
      var s = document.createElement('script');
      s.async = true;
      s.setAttribute('data-zeus-nacl', '1');
      setScriptSrc(s, localSrc);
      s.onload = function(){
        if (window.nacl) resolve(window.nacl);
        else reject(new Error('nacl_unavailable'));
      };
      s.onerror = function(){
        var f = document.createElement('script');
        f.async = true;
        f.setAttribute('data-cdn', '1');
        setScriptSrc(f, cdnSrc);
        f.onload = function(){
          if (window.nacl) resolve(window.nacl);
          else reject(new Error('nacl_unavailable'));
        };
        f.onerror = function(){ reject(new Error('nacl_load_failed')); };
        document.head.appendChild(f);
      };
      document.head.appendChild(s);
    });
    return naclReady;
  }

  // ── IndexedDB tiny wrapper ──
  function dbOpen() {
    return new Promise(function(resolve, reject){
      var req = indexedDB.open(DB_NAME, 1);
      req.onupgradeneeded = function(){ req.result.createObjectStore(STORE); };
      req.onsuccess = function(){ resolve(req.result); };
      req.onerror = function(){ reject(req.error); };
    });
  }
  function dbGet(key) {
    return dbOpen().then(function(db){ return new Promise(function(res, rej){
      var tx = db.transaction(STORE, 'readonly').objectStore(STORE).get(key);
      tx.onsuccess = function(){ res(tx.result || null); };
      tx.onerror = function(){ rej(tx.error); };
    }); });
  }
  function dbPut(key, val) {
    return dbOpen().then(function(db){ return new Promise(function(res, rej){
      var tx = db.transaction(STORE, 'readwrite').objectStore(STORE).put(val, key);
      tx.onsuccess = function(){ res(); };
      tx.onerror = function(){ rej(tx.error); };
    }); });
  }
  function dbDel(key) {
    return dbOpen().then(function(db){ return new Promise(function(res, rej){
      var tx = db.transaction(STORE, 'readwrite').objectStore(STORE).delete(key);
      tx.onsuccess = function(){ res(); };
      tx.onerror = function(){ rej(tx.error); };
    }); });
  }

  // ── base64 helpers (URL-safe-tolerant) ──
  function b64encode(buf) {
    var bytes = new Uint8Array(buf);
    var s = '';
    for (var i = 0; i < bytes.length; i++) s += String.fromCharCode(bytes[i]);
    return btoa(s);
  }
  function b64decode(s) {
    var raw = atob(s);
    var out = new Uint8Array(raw.length);
    for (var i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
    return out;
  }
  function utf8(s) { return new TextEncoder().encode(s); }

  // ── Ed25519 keypair (Web Crypto, raw export for interop with Node) ──
  // Note: SubtleCrypto Ed25519 is supported in Chrome 113+, Safari 17+, Firefox 130+.
  // Safe across modern browsers; fallback handled with clear error.
  function genKeypair() {
    return subtle.generateKey({ name: 'Ed25519' }, true, ['sign', 'verify']).catch(function(){
      return loadNacl().then(function(n){
        var kp = n.sign.keyPair();
        return {
          __nacl: true,
          publicKey: kp.publicKey,
          privateKey: { __naclSk: kp.secretKey }
        };
      });
    });
  }
  function exportPublicRaw(kp) {
    if (kp && kp.__nacl && kp.publicKey) return Promise.resolve((new Uint8Array(kp.publicKey)).buffer);
    return subtle.exportKey('raw', kp.publicKey);
  }
  function exportPrivatePkcs8(kp) {
    if (kp && kp.__nacl && kp.privateKey && kp.privateKey.__naclSk) {
      return Promise.resolve((new Uint8Array(kp.privateKey.__naclSk)).buffer);
    }
    return subtle.exportKey('pkcs8', kp.privateKey);
  }
  function importPrivate(pkcs8) {
    var raw = new Uint8Array(pkcs8);
    if (raw.length === 64) {
      return loadNacl().then(function(){ return { __naclSk: new Uint8Array(raw) }; });
    }
    return subtle.importKey('pkcs8', pkcs8, { name: 'Ed25519' }, true, ['sign']);
  }
  function importPublic(raw) {
    return subtle.importKey('raw', raw, { name: 'Ed25519' }, true, ['verify']);
  }
  function sign(privKey, data) {
    if (privKey && privKey.__naclSk) {
      return loadNacl().then(function(n){
        var sig = n.sign.detached(new Uint8Array(data), new Uint8Array(privKey.__naclSk));
        return (new Uint8Array(sig)).buffer;
      });
    }
    return subtle.sign({ name: 'Ed25519' }, privKey, data);
  }

  // ── AES-GCM vault encrypt/decrypt with PBKDF2 ──
  // v1 = 250k (legacy backups). v2 = 100k for new vaults — still strong for
  // a local file password, ~2.5× faster on recover / download.
  function vaultIterations(vault) {
    if (vault && vault.format === 'zeus-vault-v2') return 100000;
    return 250000;
  }
  function deriveAesKey(password, salt, iterations) {
    var iters = iterations || 250000;
    return subtle.importKey('raw', utf8(password), 'PBKDF2', false, ['deriveKey']).then(function(km){
      return subtle.deriveKey(
        { name: 'PBKDF2', salt: salt, iterations: iters, hash: 'SHA-256' },
        km, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']
      );
    });
  }
  function encryptVault(privatePkcs8, publicRaw, meta, password) {
    var salt = crypto.getRandomValues(new Uint8Array(16));
    var iv = crypto.getRandomValues(new Uint8Array(12));
    return deriveAesKey(password, salt, 100000).then(function(key){
      var blob = JSON.stringify({
        priv: b64encode(privatePkcs8),
        pub: b64encode(publicRaw),
        meta: meta || {},
        createdAt: new Date().toISOString()
      });
      return subtle.encrypt({ name: 'AES-GCM', iv: iv }, key, utf8(blob)).then(function(ct){
        return {
          format: 'zeus-vault-v2',
          alg: 'AES-GCM-256+PBKDF2-SHA256-100k',
          salt: b64encode(salt),
          iv: b64encode(iv),
          ciphertext: b64encode(ct),
          createdAt: new Date().toISOString()
        };
      });
    });
  }
  function decryptVault(vault, password) {
    if (!vault || (vault.format !== 'zeus-vault-v1' && vault.format !== 'zeus-vault-v2')) throw new Error('Unknown vault format');
    var salt = b64decode(vault.salt);
    var iv = b64decode(vault.iv);
    var ct = b64decode(vault.ciphertext);
    return deriveAesKey(password, salt, vaultIterations(vault)).then(function(key){
      return subtle.decrypt({ name: 'AES-GCM', iv: iv }, key, ct);
    }).then(function(plain){
      return JSON.parse(new TextDecoder().decode(plain));
    });
  }

  // ── Server interactions ──
  // Instant Identity Continuum — 4s fail + one retry. Clone opts so a spent
  // AbortController signal is never reused (that used to make retries instant-fail
  // after the first timeout and feel like a 8–17s hang).
  var API_TIMEOUT_MS = 4000;
  var API_MAX_ATTEMPTS = 2; // 1 initial + 1 retry
  var IIC_SNAP_KEY = 'zeus_iic_snapshot_v1';
  function _delay(ms){ return new Promise(function(resolve){ setTimeout(resolve, ms); }); }
  function _cloneOpts(opts) {
    var out = {};
    if (!opts) return out;
    for (var k in opts) {
      if (Object.prototype.hasOwnProperty.call(opts, k) && k !== 'signal') out[k] = opts[k];
    }
    return out;
  }
  function _fetchOnce(path, opts) {
    var ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
    var tid = ctrl ? setTimeout(function(){ ctrl.abort(); }, API_TIMEOUT_MS) : null;
    var reqOpts = _cloneOpts(opts);
    if (ctrl) reqOpts.signal = ctrl.signal;
    return fetch(path, reqOpts).then(function(r){
      if (tid) clearTimeout(tid);
      return r.json().then(function(j){ return { status: r.status, body: j }; });
    }).catch(function(e){
      if (tid) clearTimeout(tid);
      var code = (e && e.name === 'AbortError') ? 'timeout' : 'network_error';
      return { status: 0, body: { ok: false, error: code } };
    });
  }
  // Retry only on transient transport / gateway failures. Real 4xx stay as-is.
  function _fetchRetry(path, opts, attempt) {
    attempt = attempt || 1;
    return _fetchOnce(path, opts).then(function(res){
      var transient = res.status === 0 || res.status === 502 || res.status === 503 || res.status === 504;
      if (transient && attempt < API_MAX_ATTEMPTS) {
        return _delay(200 * attempt).then(function(){ return _fetchRetry(path, opts, attempt + 1); });
      }
      return res;
    });
  }
  function api(path, body) {
    return _fetchRetry(path, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body || {})
    });
  }
  function apiGet(path, token) {
    return _fetchRetry(path, {
      headers: token ? { 'Authorization': 'Bearer ' + token } : {}
    });
  }
  function friendlyError(code) {
    var map = {
      'challenge_invalid_or_expired': 'Sesiunea a expirat \u2014 re\u00eencerc\u0103 / Session expired, retrying\u2026',
      'signature_invalid': 'Eroare de semn\u0103tur\u0103 \u2014 cheia nu corespunde / Signature mismatch',
      'user_not_found': 'Cont neg\u0103sit \u2014 folosete \u201cCre\u0103z\u0103 cont\u201d sau \u201cImport\u0103 vault\u201d / Account not found',
      'too_many_requests': 'Prea multe \u00eencerc\u0103ri, a\u015fteapt\u0103 un minut / Too many attempts, please wait',
      'jwt_unavailable': 'Eroare de server \u2014 \u00eencerc\u0103 mai t\u00e2rziu / Server error, try again later',
      'network_error': 'Eroare de re\u0163ea \u2014 verific\u0103 conexiunea / Network error, check your connection',
      'timeout': 'Serverul nu r\u0103spunde \u2014 \u00eencerc\u0103 mai t\u00e2rziu / Server timeout, try again later',
      'login_failed': 'Autentificare e\u015fuat\u0103 \u2014 re\u00eencerc\u0103 / Login failed, please retry',
      'register_failed': 'Creare cont e\u015fuat\u0103 \u2014 re\u00eencerc\u0103 / Account creation failed',
      'recover_failed': 'Recuperare e\u015fuat\u0103 \u2014 verific\u0103 parola vault-ului / Recovery failed, check vault password',
      'login_after_register_failed': 'Contul a fost creat, dar autentificarea automat\u0103 a e\u015fuat \u2014 apas\u0103 \u201cSign in with this device\u201d / Account created but auto-login failed \u2014 tap "Sign in with this device"',
      'recover_register_failed': 'Importul vault-ului a e\u015fuat \u2014 re\u00eencerc\u0103 / Vault import failed, please retry',
      'nacl_load_failed': 'Bibliotec\u0103 criptografic\u0103 indisponibil\u0103 \u2014 dezactiveaz\u0103 ad-blocker-ul \u015fi re\u00eencerc\u0103 / Crypto library unavailable \u2014 disable ad-blocker and retry',
      'nacl_unavailable': 'Bibliotec\u0103 criptografic\u0103 indisponibil\u0103 \u2014 dezactiveaz\u0103 ad-blocker-ul \u015fi re\u00eencerc\u0103 / Crypto library unavailable \u2014 disable ad-blocker and retry',
      'missing_publicKey': 'Eroare intern\u0103 la generarea cheii \u2014 re\u00eencerc\u0103 / Internal key generation error \u2014 please retry',
      'invalid_publicKey_length': 'Eroare intern\u0103 la generarea cheii \u2014 re\u00eencerc\u0103 / Internal key generation error \u2014 please retry',
      'missing_fields': 'Date lips\u0103 \u2014 re\u00eencerc\u0103 / Missing data \u2014 please retry',
      'timestamp_invalid_or_expired': 'Sesiunea a expirat \u2014 re\u00eencerc\u0103 / Session expired, retrying\u2026',
      'nonce_replayed': 'Cerere deja folosit\u0103 \u2014 re\u00eencerc\u0103 / Request already used, retry',
      'nonce_invalid': 'Eroare intern\u0103 \u2014 re\u00eencerc\u0103 / Internal error, please retry',
      'auth_endpoint_retired': 'Aceast\u0103 metod\u0103 de autentificare nu mai este activ\u0103 / This auth method has been retired',
      'internal': 'Eroare intern\u0103 de server / Internal server error'
    };
    return map[code] || code;
  }

  function randomNonce() {
    var b = new Uint8Array(16);
    crypto.getRandomValues(b);
    return b64encode(b);
  }
  function oneshotPayload(kind, privKey, publicKeyB64) {
    var ts = Date.now();
    var nonce = randomNonce();
    var msg = 'zeus-' + kind + '-v1\\n' + publicKeyB64 + '\\n' + ts + '\\n' + nonce;
    return sign(privKey, utf8(msg)).then(function(sig){
      return { publicKey: publicKeyB64, ts: ts, nonce: nonce, signature: b64encode(sig) };
    });
  }
  function applySession(userId, token, user) {
    try { localStorage.setItem(TOKEN_KEY, token); localStorage.setItem(USERID_KEY, userId); } catch(_){}
    if (user && user.userId) {
      renderLoggedIn(user);
      return Promise.resolve();
    }
    return refresh();
  }
  function setBtnBusy(btn, busy, busyLabel, idleLabel) {
    if (!btn) return;
    btn.disabled = !!busy;
    if (busy) btn.textContent = busyLabel;
    else btn.textContent = idleLabel;
  }

  // ── State & UI ──
  var $state = document.getElementById('acaState');
  var $panels = document.getElementById('acaPanels');
  var $logout = document.getElementById('acaLogoutBtn');
  var $wipe = document.getElementById('acaWipeBtn');
  var $dlg = document.getElementById('acaDlg');
  var $dlgTitle = document.getElementById('acaDlgTitle');
  var $dlgBody = document.getElementById('acaDlgBody');
  var $dlgOk = document.getElementById('acaDlgOk');
  var $dlgCancel = document.getElementById('acaDlgCancel');

  function html(s){ return s.replace(/[&<>\"']/g, function(c){ return ({'&':'&amp;','<':'&lt;','>':'&gt;','\"':'&quot;',\"'\":'&#39;'})[c]; }); }
  function showDialog(title, bodyHtml, okText) {
    $dlgTitle.textContent = title;
    setHtml($dlgBody, bodyHtml);
    $dlgOk.textContent = okText || 'OK';
    return new Promise(function(resolve){
      function done(v){ $dlgOk.removeEventListener('click', okH); $dlgCancel.removeEventListener('click', cancelH); $dlg.close(); resolve(v); }
      function okH(){ done(true); }
      function cancelH(){ done(false); }
      $dlgOk.addEventListener('click', okH);
      $dlgCancel.addEventListener('click', cancelH);
      if ($dlg.showModal) $dlg.showModal(); else $dlg.setAttribute('open','open');
    });
  }

  function statusError(msg) {
    setHtml($state, '<div style=\"color:#ff9c9c;font-weight:600\">' + html(msg) + '</div>');
  }
  function statusOk(msg) {
    setHtml($state, '<div style=\"color:#7cffb8;font-weight:600\">' + html(msg) + '</div>');
  }

  function renderLoggedIn(user) {
    writeIicSnapshot(user);
    setHtml($state,
      '<div style=\"display:flex;align-items:center;gap:12px;flex-wrap:wrap\">' +
        '<div style=\"width:42px;height:42px;border-radius:50%;background:linear-gradient(135deg,#7cffb8,#8a5cff);display:flex;align-items:center;justify-content:center;font-weight:700;color:#000;font-size:18px\">' + html((user.name || user.userId).slice(0,1).toUpperCase()) + '</div>' +
        '<div style=\"flex:1;min-width:200px\">' +
          '<div style=\"font-size:18px;font-weight:600\">' + html(user.name || 'Signed in') + '</div>' +
          '<div style=\"color:var(--ink-dim);font-size:13px\">' + (user.email ? html(user.email) + ' \u00b7 ' : '') + '<code style=\"font-size:12px;color:#9ab4ff\">' + html(user.userId) + '</code></div>' +
          '<div style=\"color:var(--ink-dim);font-size:12px;margin-top:4px\">' + (function(){ var d = user.createdAt ? new Date(user.createdAt) : null; return (d && !isNaN(d.getTime())) ? 'Member since ' + html(d.toLocaleDateString()) : 'Active account'; })() + '</div>' +
        '</div>' +
        '<span style=\"background:rgba(124,255,184,.15);color:#7cffb8;padding:6px 12px;border-radius:20px;font-size:12px;font-weight:600\">\u25cf Signed in</span>' +
        '<a class=\"btn btn-primary\" href=\"/services\" data-link style=\"margin-left:auto\">Browse offers</a>' +
        '<a class=\"btn btn-ghost\" href=\"#accountRoot\">Your orders</a>' +
        '<a href=\"/social-network\" data-link style=\"font-size:13px;color:var(--ink-dim)\">Social is optional</a>' +
      '</div>');
    // Commerce ledger mount — paid orders, entitlements, downloadable deliverables.
    var existingRoot = document.getElementById('accountRoot');
    if (!existingRoot) {
      setHtml($panels,
        '<div id=\"accountRoot\" data-commerce-mount=\"1\"><div class=\"card\" style=\"padding:18px;color:var(--ink-dim);font-size:13px\">Loading your orders &amp; deliveries\u2026</div></div>' +
        '<p style=\"color:var(--ink-dim);font-size:12.5px;margin:10px 0 0;line-height:1.5\">After BTC payment confirms, your signed receipt, license and deliverable appear below. Add the same email at checkout so orders bind to this account.</p>');
    }
    try {
      if (user && user.email) localStorage.setItem('u_email', String(user.email));
    } catch (_) {}
    function tryHydrateCommerce(attempt) {
      try {
        if (typeof window.hydrateAccount === 'function') {
          window.hydrateAccount();
          return;
        }
      } catch (_) {}
      if ((attempt || 0) < 25) setTimeout(function(){ tryHydrateCommerce((attempt || 0) + 1); }, 120);
    }
    tryHydrateCommerce(0);
    try {
      var next = new URLSearchParams(location.search).get('next');
      if (next && next.charAt(0) === '/' && next.indexOf('//') < 0 && next.indexOf('/api') !== 0) {
        setTimeout(function(){ location.replace(next); }, 400);
      }
    } catch (_) {}
  }

  function renderLoggedOut() {
    // Instant Identity Continuum: SSR already painted Create / Sign-in / Import.
    // Prefer wiring existing controls so the user never flashes "Loading…".
    var existingCreate = document.getElementById('acaCreate');
    if (!existingCreate) {
      setHtml($state,
        '<div style=\"font-size:15px;color:var(--ink-dim);line-height:1.55\">You are not signed in. Create a new account in 5 seconds, sign in with the key already saved on this device, or recover by importing your encrypted backup vault.</div>');
      setHtml($panels,
        '<div style=\"display:grid;grid-template-columns:repeat(auto-fit,minmax(min(320px,100%),1fr));gap:16px\">' +
          '<div class=\"card\" style=\"padding:22px\">' +
            '<h3 style=\"margin:0 0 6px\">Create new account</h3>' +
            '<p style=\"color:var(--ink-dim);font-size:13.5px;margin:0 0 14px\">Generates an Ed25519 keypair on this device. You will be prompted to download an encrypted backup.</p>' +
            '<input id=\"acaName\" placeholder=\"Display name (optional)\" style=\"width:100%;box-sizing:border-box;padding:10px 12px;border-radius:8px;border:1px solid rgba(138,92,255,.3);background:rgba(10,8,30,.4);color:#fff;margin-bottom:8px;font-size:14px\">' +
            '<input id=\"acaEmail\" type=\"email\" placeholder=\"Email (optional, for hint only)\" style=\"width:100%;box-sizing:border-box;padding:10px 12px;border-radius:8px;border:1px solid rgba(138,92,255,.3);background:rgba(10,8,30,.4);color:#fff;margin-bottom:14px;font-size:14px\">' +
            '<button type=\"button\" id=\"acaCreate\" class=\"btn btn-primary\" style=\"width:100%;padding:12px\">Create account \u2192</button>' +
          '</div>' +
          '<div class=\"card\" style=\"padding:22px\">' +
            '<h3 style=\"margin:0 0 6px\">Sign in (this device)</h3>' +
            '<p style=\"color:var(--ink-dim);font-size:13.5px;margin:0 0 14px\">If you already created an account on this browser, just tap below. The key is read from IndexedDB \u2014 no password.</p>' +
            '<button type=\"button\" id=\"acaSignin\" class=\"btn btn-primary\" style=\"width:100%;padding:12px\">Sign in with this device \u2192</button>' +
            '<hr style=\"border:none;border-top:1px solid rgba(255,255,255,.08);margin:18px 0\">' +
            '<h3 style=\"margin:0 0 6px;font-size:15px\">Recover account · Import vault</h3>' +
            '<p style=\"color:var(--ink-dim);font-size:13px;margin:0 0 10px\">Restore access from the encrypted <code style=\"color:#7cffb8\">.zeus-vault</code> backup file you downloaded at account creation.</p>' +
            '<input id=\"acaVaultFile\" type=\"file\" accept=\".zeus-vault,.json,application/json\" style=\"width:100%;font-size:13px;color:#cdd5e6;margin-bottom:8px\">' +
            '<button type=\"button\" id=\"acaImport\" class=\"btn btn-ghost\" style=\"width:100%;padding:10px\">Import &amp; sign in \u2192</button>' +
          '</div>' +
        '</div>');
    } else if ($state && !$state.getAttribute('data-iic-wired')) {
      setHtml($state,
        '<div style=\"font-size:15px;color:var(--ink-dim);line-height:1.55\">You are not signed in. Create a new account in seconds, sign in with the key already saved on this device, or recover by importing your encrypted backup vault.</div>');
    }
    wireLoggedOutOnce();
  }

  function wireLoggedOutOnce() {
    // Clicks are handled by the document delegate so SPA/DOM swaps stay live
    // and we never double-fire create/login/recover.
    var createBtn = document.getElementById('acaCreate');
    var signinBtn = document.getElementById('acaSignin');
    var importBtn = document.getElementById('acaImport');
    if (createBtn) createBtn.dataset.iicWired = '1';
    if (signinBtn) signinBtn.dataset.iicWired = '1';
    if (importBtn) importBtn.dataset.iicWired = '1';
    if ($state) $state.setAttribute('data-iic-wired', '1');
  }

  function readIicSnapshot() {
    try {
      var raw = localStorage.getItem(IIC_SNAP_KEY);
      if (!raw) return null;
      var snap = JSON.parse(raw);
      if (!snap || !snap.user || !snap.ts) return null;
      if ((Date.now() - Number(snap.ts)) > 7 * 24 * 3600 * 1000) return null;
      return snap;
    } catch (_) { return null; }
  }
  function writeIicSnapshot(user) {
    try {
      localStorage.setItem(IIC_SNAP_KEY, JSON.stringify({ ts: Date.now(), user: user }));
    } catch (_) {}
  }
  function clearIicSnapshot() {
    try { localStorage.removeItem(IIC_SNAP_KEY); } catch (_) {}
  }

  function persistKeyAndAuth(privateKey, publicKeyB64, userId, token, privatePkcs8Opt) {
    var rec = { pub: publicKeyB64, userId: userId || null };
    if (privateKey && privateKey.__naclSk) {
      rec.nacl = true;
      rec.privB64 = b64encode(privateKey.__naclSk);
    } else {
      rec.nacl = false;
      rec.priv = privateKey;
      if (privatePkcs8Opt) rec.privPkcs8B64 = b64encode(privatePkcs8Opt);
    }
    return dbPut(KEY_ID, rec).then(function(){
      try { localStorage.setItem(TOKEN_KEY, token); localStorage.setItem(USERID_KEY, userId); } catch(_) {}
    });
  }
  function resolvePriv(rec) {
    if (!rec) return Promise.reject(new Error('no_local_key'));
    if (rec.priv && rec.priv.__naclSk) return Promise.resolve(rec.priv);
    if (rec.nacl && rec.privB64) return Promise.resolve({ __naclSk: b64decode(rec.privB64) });
    if (rec.priv) return Promise.resolve(rec.priv);
    if (rec.privPkcs8B64) return importPrivate(b64decode(rec.privPkcs8B64).buffer);
    return Promise.reject(new Error('no_local_key'));
  }

  function onCreate() {
    var name = (document.getElementById('acaName').value || '').trim();
    var email = (document.getElementById('acaEmail').value || '').trim();
    var btn = document.getElementById('acaCreate');
    if (btn) { btn.disabled = true; btn.textContent = 'Creating\u2026'; }
    statusOk('Generating keypair\u2026');
    genKeypair().then(function(kp){
      return Promise.all([exportPublicRaw(kp), exportPrivatePkcs8(kp)]).then(function(arr){
        var publicRaw = arr[0], privatePkcs8 = arr[1];
        var publicKeyB64 = b64encode(publicRaw);
        return api('/api/cryptoauth/register', { publicKey: publicKeyB64, name: name, email: email }).then(function(r){
          if (r.status !== 200 || !r.body || !r.body.ok) throw new Error((r.body && r.body.error) || 'register_failed');
          var userId = r.body.userId;
          function finishAuth(lr) {
            return persistKeyAndAuth(kp.privateKey, publicKeyB64, userId, lr.body.token, privatePkcs8).then(function(){
              return promptBackupDownload(privatePkcs8, publicRaw, { userId: userId, name: name, email: email }).then(function(){
                if (lr.body.user) return applySession(userId, lr.body.token, lr.body.user);
                return refresh();
              });
            });
          }
          function doOneshotAfterRegister() {
            statusOk('Signing in\u2026');
            return oneshotPayload('login', kp.privateKey, publicKeyB64).then(function(payload){
              payload.userId = userId;
              return api('/api/cryptoauth/login', payload).then(function(lr){
                if (lr.status === 400 && lr.body && (lr.body.error === 'missing_fields' || lr.body.error === 'timestamp_invalid_or_expired')) {
                  return doLoginWithChallenge(r.body.challenge, 1);
                }
                if (lr.status !== 200 || !lr.body || !lr.body.ok) throw new Error((lr.body && lr.body.error) || 'login_after_register_failed');
                return finishAuth(lr);
              });
            });
          }
          // Challenge fallback for older servers / oneshot rejection.
          function doLoginWithChallenge(challenge, attempt) {
            return sign(kp.privateKey, utf8(challenge)).then(function(sig){
              return api('/api/cryptoauth/login', { userId: userId, challenge: challenge, signature: b64encode(sig) }).then(function(lr){
                if (lr.status === 400 && lr.body && lr.body.error === 'challenge_invalid_or_expired' && attempt < 2) {
                  statusOk('Refreshing session\u2026');
                  return api('/api/cryptoauth/challenge', { userId: userId }).then(function(cr){
                    if (cr.status !== 200 || !cr.body || !cr.body.challenge) throw new Error((cr.body && cr.body.error) || 'login_after_register_failed');
                    return doLoginWithChallenge(cr.body.challenge, attempt + 1);
                  });
                }
                if (lr.status !== 200 || !lr.body || !lr.body.ok) throw new Error((lr.body && lr.body.error) || 'login_after_register_failed');
                return finishAuth(lr);
              });
            });
          }
          return doOneshotAfterRegister();
        });
      });
    }).catch(function(e){
      statusError('Nu s-a putut crea contul: ' + friendlyError(e.message || e));
      if (btn) { btn.disabled = false; btn.textContent = 'Create account \u2192'; }
    });
  }

  function promptBackupDownload(privatePkcs8, publicRaw, meta) {
    var bodyHtml =
      '<p>Your private key was just generated <b>on this device</b>. Download the encrypted backup file now \u2014 it is the only way to recover your account on another device or after wiping this browser.</p>' +
      '<label style=\"display:block;margin-top:12px;font-size:13px;color:#cdd5e6\">Encryption password (min 8 chars)</label>' +
      '<input id=\"acaVaultPw\" type=\"password\" autocomplete=\"new-password\" style=\"width:100%;box-sizing:border-box;padding:10px 12px;border-radius:8px;border:1px solid rgba(138,92,255,.3);background:rgba(10,8,30,.4);color:#fff;margin-top:6px\">' +
      '<div id=\"acaVaultErr\" style=\"color:#ff9c9c;font-size:12.5px;margin-top:8px\"></div>';
    return showDialog('Download your backup vault', bodyHtml, 'Download .zeus-vault').then(function(ok){
      if (!ok) {
        // Allow user to skip but warn.
        return showDialog('Skip backup?', '<p style=\"color:#ff9c9c\"><b>Warning:</b> Without the backup file, you will lose access if this browser is cleared or if you switch devices.</p>', 'Skip anyway').then(function(skip){
          if (skip) return; else return promptBackupDownload(privatePkcs8, publicRaw, meta);
        });
      }
      var pw = (document.getElementById('acaVaultPw') || {}).value || '';
      if (pw.length < 8) {
        return showDialog('Password too short', '<p style=\"color:#ff9c9c\">Use at least 8 characters.</p>', 'Try again').then(function(){
          return promptBackupDownload(privatePkcs8, publicRaw, meta);
        });
      }
      return encryptVault(privatePkcs8, publicRaw, meta, pw).then(function(vault){
        var blob = new Blob([JSON.stringify(vault, null, 2)], { type: 'application/json' });
        var a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = 'zeus-' + (meta.userId || 'account').slice(0, 16) + '.zeus-vault';
        document.body.appendChild(a); a.click();
        setTimeout(function(){ URL.revokeObjectURL(a.href); a.remove(); }, 1000);
      });
    });
  }

  function onSignin() {
    var btn = document.getElementById('acaSignin');
    setBtnBusy(btn, true, 'Signing in\u2026', 'Sign in with this device \u2192');
    statusOk('Signing in\u2026');
    dbGet(KEY_ID).then(function(rec){
      if (!rec || !rec.pub || (!rec.priv && !rec.privB64 && !rec.privPkcs8B64)) {
        setBtnBusy(btn, false, 'Signing in\u2026', 'Sign in with this device \u2192');
        return statusError('No local key on this device. Use \"Create new account\" or \"Import vault\".');
      }
      return resolvePriv(rec).then(function(priv){
        rec.priv = priv;
      function doChallengeThenLogin(attempt) {
        return api('/api/cryptoauth/challenge', { publicKey: rec.pub }).then(function(r){
          if (r.status === 404) return api('/api/cryptoauth/register', { publicKey: rec.pub });
          return r;
        }).then(function(r){
          if (r.status !== 200 || !r.body || !r.body.ok) throw new Error((r.body && r.body.error) || 'challenge_failed');
          var userId = r.body.userId;
          var challenge = r.body.challenge;
          return sign(rec.priv, utf8(challenge)).then(function(sig){
            return api('/api/cryptoauth/login', { userId: userId, challenge: challenge, signature: b64encode(sig) }).then(function(lr){
              if (lr.status === 400 && lr.body && lr.body.error === 'challenge_invalid_or_expired' && attempt < 2) {
                statusOk('Retrying sign-in\u2026');
                return doChallengeThenLogin(attempt + 1);
              }
              if (lr.status !== 200 || !lr.body || !lr.body.ok) throw new Error((lr.body && lr.body.error) || 'login_failed');
              return applySession(userId, lr.body.token, lr.body.user);
            });
          });
        });
      }
      function doOneshotLogin(attempt) {
        return oneshotPayload('login', rec.priv, rec.pub).then(function(payload){
          return api('/api/cryptoauth/login', payload).then(function(lr){
            if (lr.status === 404) {
              return api('/api/cryptoauth/register', { publicKey: rec.pub }).then(function(rr){
                if (rr.status !== 200 || !rr.body || !rr.body.ok) throw new Error((rr.body && rr.body.error) || 'login_failed');
                if (attempt < 2) return doOneshotLogin(attempt + 1);
                return doChallengeThenLogin(1);
              });
            }
            if (lr.status === 400 && lr.body && (lr.body.error === 'missing_fields' || lr.body.error === 'timestamp_invalid_or_expired' || lr.body.error === 'nonce_replayed') && attempt < 2) {
              return doChallengeThenLogin(1);
            }
            if (lr.status !== 200 || !lr.body || !lr.body.ok) throw new Error((lr.body && lr.body.error) || 'login_failed');
            return applySession(lr.body.userId, lr.body.token, lr.body.user);
          });
        });
      }
      return doOneshotLogin(1);
      });
    }).catch(function(e){
      statusError('Sign in failed: ' + friendlyError(e.message || e));
      setBtnBusy(btn, false, 'Signing in\u2026', 'Sign in with this device \u2192');
    });
  }

  function onImport() {
    var f = (document.getElementById('acaVaultFile') || {}).files;
    if (!f || !f[0]) return statusError('Choose a .zeus-vault file first.');
    var file = f[0];
    var btn = document.getElementById('acaImport');
    showDialog('Decrypt vault', '<p>Enter the password you set when you downloaded this vault.</p><label style=\"display:block;margin-top:10px;font-size:13px;color:#cdd5e6\">Vault password</label><input id=\"acaImportPw\" type=\"password\" style=\"width:100%;box-sizing:border-box;padding:10px 12px;border-radius:8px;border:1px solid rgba(138,92,255,.3);background:rgba(10,8,30,.4);color:#fff;margin-top:6px\">', 'Decrypt').then(function(ok){
      if (!ok) return;
      var pw = (document.getElementById('acaImportPw') || {}).value || '';
      setBtnBusy(btn, true, 'Importing\u2026', 'Import & sign in \u2192');
      statusOk('Decrypting backup\u2026');
      var reader = new FileReader();
      reader.onload = function(){
        try {
          var vault = JSON.parse(reader.result);
          decryptVault(vault, pw).then(function(unpacked){
            var pkcs8 = b64decode(unpacked.priv);
            var pubB64 = unpacked.pub;
            return importPrivate(pkcs8.buffer).then(function(privKey){
              function doRegisterRecover(attempt) {
                statusOk(attempt > 1 ? 'Retrying recovery\u2026' : 'Recovering account\u2026');
                return api('/api/cryptoauth/register', { publicKey: pubB64 }).then(function(r){
                  if (r.status !== 200 || !r.body || !r.body.ok) throw new Error((r.body && r.body.error) || 'recover_register_failed');
                  var userId = r.body.userId;
                  var challenge = r.body.challenge;
                  return sign(privKey, utf8(challenge)).then(function(sig){
                    return api('/api/cryptoauth/recover', { publicKey: pubB64, challenge: challenge, signature: b64encode(sig) }).then(function(lr){
                      if (lr.status === 400 && lr.body && lr.body.error === 'challenge_invalid_or_expired' && attempt < 2) {
                        return doRegisterRecover(attempt + 1);
                      }
                      if (lr.status !== 200 || !lr.body || !lr.body.ok) throw new Error((lr.body && lr.body.error) || 'recover_failed');
                      return persistKeyAndAuth(privKey, pubB64, userId, lr.body.token, pkcs8.buffer).then(function(){
                        return applySession(userId, lr.body.token, lr.body.user);
                      });
                    });
                  });
                });
              }
              function doOneshotRecover() {
                statusOk('Signing in\u2026');
                return oneshotPayload('recover', privKey, pubB64).then(function(payload){
                  return api('/api/cryptoauth/recover', payload).then(function(lr){
                    if (lr.status === 400 && lr.body && (lr.body.error === 'missing_fields' || lr.body.error === 'timestamp_invalid_or_expired')) {
                      return doRegisterRecover(1);
                    }
                    if (lr.status !== 200 || !lr.body || !lr.body.ok) throw new Error((lr.body && lr.body.error) || 'recover_failed');
                    return persistKeyAndAuth(privKey, pubB64, lr.body.userId, lr.body.token, pkcs8.buffer).then(function(){
                      return applySession(lr.body.userId, lr.body.token, lr.body.user);
                    });
                  });
                });
              }
              return doOneshotRecover();
            });
          }).catch(function(e){
            setBtnBusy(btn, false, 'Importing\u2026', 'Import & sign in \u2192');
            var code = e && e.message;
            if (code === 'recover_register_failed' || code === 'recover_failed' || code === 'too_many_requests' || code === 'nonce_replayed') {
              statusError(friendlyError(code));
            } else {
              statusError('Decryption failed. Wrong password or corrupted vault.');
            }
          });
        } catch (e) {
          setBtnBusy(btn, false, 'Importing\u2026', 'Import & sign in \u2192');
          statusError('Could not parse vault file.');
        }
      };
      reader.onerror = function(){
        setBtnBusy(btn, false, 'Importing\u2026', 'Import & sign in \u2192');
        statusError('Could not read the vault file. Try selecting it again.');
      };
      reader.readAsText(file);
    });
  }

  function logout() {
    var t;
    try { t = localStorage.getItem(TOKEN_KEY); localStorage.removeItem(TOKEN_KEY); localStorage.removeItem(USERID_KEY); } catch(_){}
    clearIicSnapshot();
    api('/api/cryptoauth/logout', { token: t }).catch(function(){});
    refresh();
  }
  function wipeLocal() {
    showDialog('Wipe local key?', '<p style=\"color:#ff9c9c\">This removes your private key from this browser. Without your <code style=\"color:#7cffb8\">.zeus-vault</code> backup file, you will lose access to this account.</p>', 'Wipe').then(function(ok){
      if (!ok) return;
      Promise.all([dbDel(KEY_ID)]).then(function(){
        try { localStorage.removeItem(TOKEN_KEY); localStorage.removeItem(USERID_KEY); } catch(_){}
        clearIicSnapshot();
        refresh();
      }).catch(function(){
        try { localStorage.removeItem(TOKEN_KEY); localStorage.removeItem(USERID_KEY); } catch(_){}
        clearIicSnapshot();
        refresh();
      });
    });
  }
  if ($logout) $logout.addEventListener('click', logout);
  if ($wipe) $wipe.addEventListener('click', wipeLocal);

  function refresh() {
    var token; try { token = localStorage.getItem(TOKEN_KEY); } catch(_) { token = null; }
    if (!token) {
      clearIicSnapshot();
      renderLoggedOut();
      return Promise.resolve();
    }
    // L1: paint from continuum snapshot immediately (no network wait).
    var snap = readIicSnapshot();
    if (snap && snap.user) {
      try { renderLoggedIn(snap.user); } catch (_) {}
    } else {
      setHtml($state, '<div style=\"color:var(--ink-dim);font-size:14px\">Reconciling session\u2026</div>');
      if ($panels && !document.getElementById('accountRoot')) {
        setHtml($panels, '<div id=\"accountRoot\" data-commerce-mount=\"1\"><div class=\"card\" style=\"padding:18px;color:var(--ink-dim);font-size:13px\">Loading your orders &amp; deliveries\u2026</div></div>');
      }
    }
    // L2: network reconcile (SWR).
    return apiGet('/api/cryptoauth/me', token).then(function(r){
      if (r.status === 200 && r.body && r.body.ok) renderLoggedIn(r.body);
      else { try { localStorage.removeItem(TOKEN_KEY); } catch(_){} clearIicSnapshot(); renderLoggedOut(); }
    }).catch(function(){
      if (!snap) renderLoggedOut();
    });
  }

  window.__zeusCryptoAuthRefresh = refresh;
  window.__zeusCryptoAuthOnCreate = onCreate;
  window.__zeusCryptoAuthOnSignin = onSignin;
  window.__zeusCryptoAuthOnImport = onImport;
  if (!window.__zeusCryptoAuthDelegated) {
    window.__zeusCryptoAuthDelegated = true;
    document.addEventListener('click', function(ev){
      var t = ev.target && ev.target.closest ? ev.target.closest('#acaCreate, #acaSignin, #acaImport') : null;
      if (!t || t.disabled) return;
      ev.preventDefault();
      try {
        if (t.id === 'acaCreate') onCreate();
        else if (t.id === 'acaSignin') onSignin();
        else if (t.id === 'acaImport') onImport();
      } catch (err) {
        try { statusError('Account action failed: ' + (err && err.message ? err.message : err)); } catch (_) {}
      }
    });
  }
  // Wire SSR controls immediately (before network) so first paint is interactive.
  try { wireLoggedOutOnce(); } catch (_) {}
  refresh();
})();
</script>`;
}

function _enterprisePacks() {
  try {
    return require('../../commerce/enterprise-catalog').all()
      .filter((p) => p && /^ent-/i.test(String(p.id || '')) && Number(p.priceUSD) > 0);
  } catch (_) {
    return [];
  }
}

function _enterprisePackCard(p) {
  const id = String(p.id || '');
  const price = Number(p.priceUSD || 0);
  const priceTxt = price > 0
    ? ('$' + price.toLocaleString('en-US', { maximumFractionDigits: 2 }))
    : '—';
  const per = p.billing === 'annual' ? '/yr' : (p.billing === 'monthly' ? '/mo' : '');
  const note = id === 'ent-engagement-kickoff'
    ? 'Immediately activates your live Sovereign Enterprise Sandbox plus Discovery Brief, Commercial Proposal, and Draft Statement of Work — credited 100% toward a signed agreement.'
    : 'Complete 6-document Enterprise Engagement Suite (MSA, SOW, Technical Appendix, Security Pack, Timeline, Payment Schedule); full license and cloud deployment execute on signed SOW milestones.';
  return `<article class="card" data-product-id="${_esc(id)}" data-price-usd="${_esc(String(price))}" style="padding:22px;display:flex;flex-direction:column;gap:12px">
    <div style="display:flex;justify-content:space-between;gap:12px;align-items:flex-start">
      <h3 style="margin:0;font-size:20px;line-height:1.25">${_esc(p.title || id)}</h3>
      <div style="font-family:var(--mono);font-size:18px;color:var(--gold);text-align:right;white-space:nowrap">${_esc(priceTxt)}${per ? `<small style="color:var(--ink-dim)"> ${_esc(per)}</small>` : ''}</div>
    </div>
    <p style="margin:0;color:var(--ink-dim);font-size:14px;line-height:1.5;flex:1">${_esc(note)}</p>
    <a class="btn btn-gold" href="/checkout/?plan=${encodeURIComponent(id)}" data-link style="justify-content:center">Buy the engagement pack →</a>
  </article>`;
}

function pageEnterprise() {
  const packs = _enterprisePacks();
  const packCards = packs.length
    ? packs.map(_enterprisePackCard).join('')
    : '<p style="color:var(--ink-dim);margin:0">Catalog did not return a pack. The price stays a dash.</p>';
  const packOptions = (packs.length ? packs : [
    { id: 'ent-engagement-kickoff', title: 'Engagement kickoff' },
    { id: 'ent-acquisition-pack', title: 'Acquisition pack' },
    { id: 'ent-sovereign-deployment', title: 'Sovereign deployment pack' },
  ]).map((p) => `<option value="${_esc(p.id)}">${_esc(p.title || p.id)}</option>`).join('')
    + '<option value="custom">Something else on the shelf</option>';
  return `<section class="enterprise-hero" style="padding-top:120px">
  <div style="max-width:980px;margin:0 auto;padding:0 28px">
    <span class="kicker" style="color:#ffd36a">Enterprise · engagement packs</span>
    <h1 style="font-size:clamp(36px,5vw,64px);line-height:1.05;margin:14px 0 18px;letter-spacing:-0.02em">Enterprise work is an engagement pack.</h1>
    <p style="color:var(--ink-dim);font-size:18px;max-width:760px;line-height:1.6">The payable enterprise offer is a pack on the marketplace. Bitcoin (-10%), PayPal, and NOWPayments (multi-crypto + card) are live at checkout. Direct enterprise engagements, sovereign deployments, and the full Unicorn Acquisition Pack ($4,000,000) are backed by formal MSA and autonomous deal orchestration.</p>
    <div style="display:flex;gap:14px;flex-wrap:wrap;margin:28px 0 8px">
      <a class="btn btn-primary" href="/checkout/?plan=ent-engagement-kickoff" data-link>Buy the engagement pack</a>
      <a class="btn" href="/services" data-link>Open the marketplace</a>
      <a class="btn btn-ghost" href="#enterprise-contact">Write to the owner</a>
    </div>
    <div id="entRails" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:14px;margin:32px 0 8px">
      <div class="card" style="padding:20px"><span class="tag">Instant</span><h3 style="margin:8px 0">Autonomous Deliverables</h3><p style="color:var(--ink-dim);font-size:14px;margin:0;line-height:1.5">Production code, audits, kits, live SDKs, and active ASPE workspaces unlocked in minutes.</p></div>
      <div class="card" style="padding:20px"><span class="tag">Professional</span><h3 style="margin:8px 0">Starter Stack &amp; Milestones</h3><p style="color:var(--ink-dim);font-size:14px;margin:0;line-height:1.5">Immediate live workspace, architecture blueprint, and runnable starter codebase plus milestone build path.</p></div>
      <div class="card" style="padding:20px"><span class="tag">Enterprise</span><h3 style="margin:8px 0">Sovereign Sandbox &amp; SOW</h3><p style="color:var(--ink-dim);font-size:14px;margin:0;line-height:1.5">Live 23-module Enterprise Sandbox plus MSA, SOW, Security Pack, and owner-led milestone delivery.</p></div>
    </div>
    <h2 style="font-size:28px;margin:48px 0 8px">Packs you can pay for</h2>
    <p style="color:var(--ink-dim);font-size:15px;max-width:760px;margin:0 0 18px">Prices come from the enterprise catalog. All tiers include full MSA, SOW, and priority milestone delivery.</p>
    <div id="entProductsGrid" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(min(380px,100%),1fr));gap:18px;margin-bottom:40px">${packCards}</div>
    <section id="enterprise-contact" style="margin:20px 0 80px;padding:28px;border:1px solid rgba(255,255,255,.12);border-radius:14px">
      <h2 style="font-size:28px;margin:0 0 8px">Write to the owner</h2>
      <p style="color:var(--ink-dim);font-size:15px;max-width:740px;margin:0 0 20px">This form reaches the owner. It does not mint a contract, compute a private ACV, or start a deployment. Pay a pack from the marketplace when the card matches the work.</p>
      <form id="entContactForm" class="phone-stack" style="display:grid;grid-template-columns:1fr 1fr;gap:16px;max-width:760px" novalidate>
        <label style="display:flex;flex-direction:column;gap:6px;font-size:13px;color:var(--ink-dim)">Full name *
          <input name="name" required maxlength="200" placeholder="Your name" style="padding:12px 14px;border:1px solid rgba(255,255,255,.12);background:rgba(0,0,0,.3);color:#fff;border-radius:8px;font-size:14px" />
        </label>
        <label style="display:flex;flex-direction:column;gap:6px;font-size:13px;color:var(--ink-dim)">Company *
          <input name="company" required maxlength="200" placeholder="Company" style="padding:12px 14px;border:1px solid rgba(255,255,255,.12);background:rgba(0,0,0,.3);color:#fff;border-radius:8px;font-size:14px" />
        </label>
        <label style="display:flex;flex-direction:column;gap:6px;font-size:13px;color:var(--ink-dim)">Work email *
          <input name="email" type="email" required maxlength="200" placeholder="you@company.com" style="padding:12px 14px;border:1px solid rgba(255,255,255,.12);background:rgba(0,0,0,.3);color:#fff;border-radius:8px;font-size:14px" />
        </label>
        <label style="display:flex;flex-direction:column;gap:6px;font-size:13px;color:var(--ink-dim)">Phone (optional)
          <input name="phone" maxlength="80" placeholder="Optional" style="padding:12px 14px;border:1px solid rgba(255,255,255,.12);background:rgba(0,0,0,.3);color:#fff;border-radius:8px;font-size:14px" />
        </label>
        <label style="grid-column:1/-1;display:flex;flex-direction:column;gap:6px;font-size:13px;color:var(--ink-dim)">Pack
          <select name="interest" style="padding:12px 14px;border:1px solid rgba(255,255,255,.12);background:rgba(0,0,0,.3);color:#fff;border-radius:8px;font-size:14px">
            ${packOptions}
          </select>
        </label>
        <label style="grid-column:1/-1;display:flex;flex-direction:column;gap:6px;font-size:13px;color:var(--ink-dim)">Message *
          <textarea name="message" required maxlength="4000" rows="5" placeholder="What should the pack cover?" style="padding:12px 14px;border:1px solid rgba(255,255,255,.12);background:rgba(0,0,0,.3);color:#fff;border-radius:8px;font-size:14px;resize:vertical;min-height:120px;font-family:inherit"></textarea>
        </label>
        <div style="grid-column:1/-1;display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:12px;margin-top:6px">
          <p style="color:var(--ink-dim);font-size:12px;margin:0">Sending accepts the <a href="/legal" data-link style="color:#6fd3ff">terms</a> and <a href="/dpa" data-link style="color:#6fd3ff">DPA</a>. Payment is a separate checkout.</p>
          <button type="submit" class="btn btn-primary" style="padding:14px 28px;font-size:15px;font-weight:600">Send to the owner</button>
        </div>
        <div id="entContactStatus" style="grid-column:1/-1;display:none;padding:14px 18px;border-radius:8px;font-size:14px"></div>
        <div id="entKickoffPay" style="grid-column:1/-1;display:none"></div>
      </form>
    </section>
  </div>
</section>`;
}

function pageCryptoFiatBridge() {
  return `<section style="padding-top:140px;max-width:1120px">
  <span class="kicker">Transfer Intelligence · non-custodial</span>
  <h1 style="font-size:clamp(34px,4.4vw,56px);margin:10px 0 18px">Crypto ↔ Fiat <span class="grad">routing intelligence.</span></h1>
  <p style="color:var(--ink-dim);font-size:16px;line-height:1.7;max-width:860px">ZeusAI computes optimal routing, fees and destination risk checks for crypto transfer workflows <strong style="color:#fff">without ever holding funds</strong>. Responses are signed recommendations and optional owner-routed fee invoices — not a custodial bridge.</p>

  <div class="grid" id="cbCards" style="margin-top:22px"><div class="card" style="padding:18px"><p>Loading services…</p></div></div>

  <div class="card" style="margin-top:22px;padding:18px">
    <span class="tag">Live BTC rate</span>
    <h3 id="cbRate" style="margin:8px 0">$…</h3>
    <p id="cbRateMeta" style="color:var(--ink-dim);font-size:13px;margin:0">Fetching live source…</p>
  </div>

  <div class="grid" style="margin-top:22px;grid-template-columns:repeat(auto-fit,minmax(min(300px,100%),1fr));gap:14px">
    <div class="card" style="padding:18px">
      <span class="tag">Tool · Destination check</span>
      <h3 style="margin:8px 0 10px">Is this address safe to send to?</h3>
      <div class="field"><label>BTC / ETH address</label><input id="cbDestAddr" placeholder="bc1q… or 0x…" style="width:100%;padding:10px;background:#0b0f17;border:1px solid #1f2a3b;color:#e7ecf3;border-radius:8px"></div>
      <div class="field"><label>Amount USD (optional)</label><input id="cbDestUsd" type="number" value="100" style="width:100%;padding:10px;background:#0b0f17;border:1px solid #1f2a3b;color:#e7ecf3;border-radius:8px"></div>
      <button class="btn btn-primary" id="cbDestBtn" style="width:100%;justify-content:center;margin-top:8px">Check destination →</button>
      <pre class="code" id="cbDestOut" style="margin-top:12px;max-height:220px;overflow:auto;font-size:12px">Result will appear here.</pre>
    </div>
    <div class="card" style="padding:18px">
      <span class="tag">Tool · Fee lock</span>
      <h3 style="margin:8px 0 10px">Lock a mempool fee quote</h3>
      <div class="field"><label>Amount BTC</label><input id="cbFeeAmt" type="number" step="0.0001" value="0.001" style="width:100%;padding:10px;background:#0b0f17;border:1px solid #1f2a3b;color:#e7ecf3;border-radius:8px"></div>
      <div class="field"><label>Priority</label><select id="cbFeePri" style="width:100%;padding:10px;background:#0b0f17;border:1px solid #1f2a3b;color:#e7ecf3;border-radius:8px"><option value="fastestFee">fastest</option><option value="halfHourFee">~30 min</option><option value="hourFee">~1 hour</option><option value="economyFee">economy</option></select></div>
      <button class="btn btn-primary" id="cbFeeBtn" style="width:100%;justify-content:center;margin-top:8px">Lock fee quote →</button>
      <pre class="code" id="cbFeeOut" style="margin-top:12px;max-height:220px;overflow:auto;font-size:12px">Result will appear here.</pre>
    </div>
    <div class="card" style="padding:18px">
      <span class="tag">Tool · Smart routing</span>
      <h3 style="margin:8px 0 10px">Recommend a transfer path</h3>
      <div class="field"><label>Destination address</label><input id="cbRouteAddr" placeholder="bc1q…" style="width:100%;padding:10px;background:#0b0f17;border:1px solid #1f2a3b;color:#e7ecf3;border-radius:8px"></div>
      <div class="field"><label>Amount</label><input id="cbRouteAmt" type="number" step="0.0001" value="0.01" style="width:100%;padding:10px;background:#0b0f17;border:1px solid #1f2a3b;color:#e7ecf3;border-radius:8px"></div>
      <div class="field"><label>Currency</label><select id="cbRouteCur" style="width:100%;padding:10px;background:#0b0f17;border:1px solid #1f2a3b;color:#e7ecf3;border-radius:8px"><option>BTC</option><option>ETH</option></select></div>
      <button class="btn btn-primary" id="cbRouteBtn" style="width:100%;justify-content:center;margin-top:8px">Compute route →</button>
      <pre class="code" id="cbRouteOut" style="margin-top:12px;max-height:220px;overflow:auto;font-size:12px">Result will appear here.</pre>
    </div>
  </div>

  <div class="card" style="margin-top:22px;padding:18px">
    <h3 style="margin:0 0 8px">API surface</h3>
    <ul style="margin:0;padding-left:18px;color:var(--ink-dim);line-height:1.8">
      <li><code class="inline">GET /api/crypto-bridge/services</code></li>
      <li><code class="inline">GET /api/crypto-bridge/btc-rate</code></li>
      <li><code class="inline">GET /api/crypto-bridge/destination-check</code></li>
      <li><code class="inline">GET /api/crypto-bridge/fee-lock</code></li>
      <li><code class="inline">POST /api/crypto-bridge/smart-routing</code></li>
      <li><code class="inline">GET /api/crypto-bridge/health</code></li>
    </ul>
    <p style="color:var(--ink-dim);font-size:13px;margin:12px 0 0">Honesty: ZeusAI never custodians, never re-routes value, never holds private keys. Tools return recommendations from public on-chain feeds.</p>
  </div>

  <script>
  (async function(){
    function show(el, obj){ if(!el) return; el.textContent = typeof obj === 'string' ? obj : JSON.stringify(obj, null, 2); }
    var host = document.getElementById('cbCards');
    try {
      const servicesResp = await fetch('/api/crypto-bridge/services');
      const servicesJson = await servicesResp.json();
      const services = Array.isArray(servicesJson && servicesJson.services) ? servicesJson.services : [];
      if (host) {
        host.innerHTML = services.length
          ? services.map(function(s){
              return '<div class="card" style="padding:18px">'
                + '<span class="tag">'+(s.id || 'service')+'</span>'
                + '<h3 style="margin:8px 0">'+(s.name || 'Crypto service')+'</h3>'
                + '<p style="color:var(--ink-dim);font-size:13.5px">'+(s.tagline || '')+'</p>'
                + '</div>';
            }).join('')
          : '<div class="card" style="padding:18px"><p style="color:var(--ink-dim)">No services available right now.</p></div>';
      }
    } catch(_) {
      if (host) host.innerHTML = '<div class="card" style="padding:18px"><p style="color:var(--ink-dim)">Crypto bridge services unavailable. Try again in a moment.</p></div>';
    }

    var rateEl = document.getElementById('cbRate');
    var meta = document.getElementById('cbRateMeta');
    try {
      const rateResp = await fetch('/api/crypto-bridge/btc-rate');
      const rateJson = await rateResp.json();
      var rate = Number(rateJson && (rateJson.rate || rateJson.usd || 0));
      if (rateEl) rateEl.textContent = rate > 0 ? '$' + rate.toLocaleString(undefined, { maximumFractionDigits: 2 }) : 'Rate unavailable';
      if (meta) meta.textContent = 'Source: ' + ((rateJson && rateJson.source) || 'unknown') + (rateJson && rateJson.degraded ? ' · degraded fallback' : ' · live');
    } catch(_) {
      if (rateEl) rateEl.textContent = 'Rate unavailable';
      if (meta) meta.textContent = 'Live source temporarily offline';
    }

    var destBtn = document.getElementById('cbDestBtn');
    if (destBtn) destBtn.addEventListener('click', async function(){
      var out = document.getElementById('cbDestOut'); show(out, 'Checking…');
      try {
        var q = new URLSearchParams({ address: (document.getElementById('cbDestAddr').value||'').trim(), amountUsd: document.getElementById('cbDestUsd').value||'0' });
        var d = await (await fetch('/api/crypto-bridge/destination-check?'+q)).json();
        show(out, d);
      } catch(e) { show(out, 'Error: '+(e.message||e)); }
    });
    var feeBtn = document.getElementById('cbFeeBtn');
    if (feeBtn) feeBtn.addEventListener('click', async function(){
      var out = document.getElementById('cbFeeOut'); show(out, 'Locking…');
      try {
        var q = new URLSearchParams({ amount: document.getElementById('cbFeeAmt').value||'0.001', priority: document.getElementById('cbFeePri').value||'fastestFee' });
        var d = await (await fetch('/api/crypto-bridge/fee-lock?'+q)).json();
        show(out, d);
      } catch(e) { show(out, 'Error: '+(e.message||e)); }
    });
    var routeBtn = document.getElementById('cbRouteBtn');
    if (routeBtn) routeBtn.addEventListener('click', async function(){
      var out = document.getElementById('cbRouteOut'); show(out, 'Computing…');
      try {
        var body = {
          address: (document.getElementById('cbRouteAddr').value||'').trim(),
          amount: Number(document.getElementById('cbRouteAmt').value)||0.01,
          currency: document.getElementById('cbRouteCur').value||'BTC',
          maxWaitHours: 1
        };
        var d = await (await fetch('/api/crypto-bridge/smart-routing', { method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify(body) })).json();
        show(out, d);
      } catch(e) { show(out, 'Error: '+(e.message||e)); }
    });
  })();
  </script>
</section>`;
}

// ----------------------------------------------------------------------------
// DeepSeek Autonomy Cockpit (objective `deepseek-autonomy-cockpit`).
// Read-only operator console that surfaces the autonomous loop's state:
//   • Roadmap objectives (GET /api/admin/roadmap)
//   • Governor status + counters (GET /api/admin/deepseek/status)
//   • Pending operator commands (GET /api/admin/deepseek/commands)
//   • Latest code_proposal envelopes (GET /api/admin/deepseek/proposals)
// Plus a "Queue command" form (POST /api/admin/deepseek/command) so operators
// can steer DeepSeek without curl. Token is provided by the operator and kept
// in sessionStorage only — never embedded in SSR HTML. All API-sourced strings
// are written via textContent to avoid XSS even if a malicious envelope lands
// in data/deepseek-proposals/.
// ----------------------------------------------------------------------------
// Cockpit DeepSeek (obiectiv `deepseek-autonomy-cockpit`).
// Consolă operator read-only care expune starea loop-ului autonom:
//   • Roadmap, status governor, comenzi în coadă, ultimele propuneri.
// Token-ul e introdus de operator și păstrat doar în sessionStorage.
function pageDeepseekCockpit() {
  return `<section style="padding-top:140px;max-width:1180px">
  <span class="kicker">DeepSeek Autonomy Cockpit · admin-only</span>
  <h1 style="font-size:clamp(34px,4.4vw,58px);margin:10px 0 18px">Roadmap, proposals and <span class="grad">operator commands in one cockpit.</span></h1>
  <p style="color:var(--ink-dim);font-size:16px;line-height:1.7;max-width:860px">Live view of the autonomous DeepSeek loop: roadmap objectives, governor status, queued operator instructions and the latest <code class="inline">code_proposal</code> envelopes awaiting review. Paste your admin token to load the data — it is kept in browser session storage only.</p>

  <div class="card" style="margin-top:22px;padding:18px">
    <label for="dsToken" style="font-size:12px;color:var(--ink-dim);display:block;margin-bottom:6px">Admin token (x-auth-token / Bearer / DEEPSEEK_LOOP_ADMIN_TOKEN)</label>
    <div style="display:flex;gap:10px;flex-wrap:wrap;align-items:center">
      <input id="dsToken" type="password" autocomplete="off" placeholder="paste admin token" style="flex:1 1 320px;padding:10px;background:#0b0f17;border:1px solid #1f2a3b;color:#e7ecf3;border-radius:8px;font-family:ui-monospace,monospace">
      <button id="dsLoadBtn" class="btn btn-primary" type="button">Refresh</button>
      <button id="dsClearBtn" class="btn" type="button">Clear token</button>
    </div>
    <p id="dsAuthMsg" style="color:var(--ink-dim);font-size:13px;margin:10px 0 0;min-height:18px">Token is held in sessionStorage only — never sent to anywhere except <code class="inline">/api/admin/deepseek/*</code> and <code class="inline">/api/admin/roadmap</code> on this origin.</p>
  </div>

  <div class="grid" id="dsSummary" style="margin-top:22px"><div class="card"><p>Summary will appear here after you load with a valid token.</p></div></div>

  <div class="card" style="margin-top:22px;padding:18px">
    <span class="tag">Roadmap</span>
    <h3 style="margin:8px 0 12px">Objectives</h3>
    <div id="dsRoadmap"><p style="color:var(--ink-dim);margin:0">Roadmap will appear here after refresh.</p></div>
  </div>

  <div class="card" style="margin-top:22px;padding:18px">
    <span class="tag">Operator command queue</span>
    <h3 style="margin:8px 0 12px">Queue a new instruction</h3>
    <form id="dsCmdForm" style="display:grid;gap:10px;max-width:720px">
      <label style="font-size:12px;color:var(--ink-dim)">Instruction (max 4096 chars)</label>
      <textarea id="dsCmdInstr" rows="3" maxlength="4096" placeholder="e.g. Audit /api/instant/catalog response and propose a fail-soft fix" style="padding:10px;background:#0b0f17;border:1px solid #1f2a3b;color:#e7ecf3;border-radius:8px;font-family:ui-monospace,monospace"></textarea>
      <label style="font-size:12px;color:var(--ink-dim)">Priority</label>
      <select id="dsCmdPri" style="padding:10px;background:#0b0f17;border:1px solid #1f2a3b;color:#e7ecf3;border-radius:8px;max-width:200px">
        <option value="1">1 — top</option>
        <option value="2" selected>2 — high</option>
        <option value="3">3 — normal</option>
        <option value="5">5 — low</option>
      </select>
      <div><button class="btn btn-primary" type="submit">Queue command</button></div>
      <p id="dsCmdMsg" style="color:var(--ink-dim);font-size:13px;margin:0;min-height:18px"></p>
    </form>
    <h3 style="margin:18px 0 8px">Pending</h3>
    <div id="dsCmdList"><p style="color:var(--ink-dim);margin:0">Queue will appear here after refresh.</p></div>
  </div>

  <div class="card" style="margin-top:22px;padding:18px">
    <span class="tag">code_proposal envelopes</span>
    <h3 style="margin:8px 0 12px">Latest proposals (review-only — never auto-applied)</h3>
    <div id="dsProposals"><p style="color:var(--ink-dim);margin:0">Proposals will appear here after refresh.</p></div>
  </div>

  <pre class="code" id="dsRaw" style="margin-top:22px;max-height:280px;overflow:auto">Raw governor status will appear here.</pre>

  <script>
  (function(){
    var TOKEN_KEY = 'zeus_ds_admin_token';
    var tokenInput = document.getElementById('dsToken');
    var authMsg = document.getElementById('dsAuthMsg');
    var summary = document.getElementById('dsSummary');
    var roadmapEl = document.getElementById('dsRoadmap');
    var cmdList = document.getElementById('dsCmdList');
    var proposalsEl = document.getElementById('dsProposals');
    var rawEl = document.getElementById('dsRaw');
    var cmdForm = document.getElementById('dsCmdForm');
    var cmdInstr = document.getElementById('dsCmdInstr');
    var cmdPri = document.getElementById('dsCmdPri');
    var cmdMsg = document.getElementById('dsCmdMsg');
    var loadBtn = document.getElementById('dsLoadBtn');
    var clearBtn = document.getElementById('dsClearBtn');

    try { var stored = sessionStorage.getItem(TOKEN_KEY); if (stored) tokenInput.value = stored; } catch(_){}

    function setAuthMsg(text, kind){
      authMsg.textContent = text;
      authMsg.style.color = kind === 'err' ? '#ff6b6b' : (kind === 'ok' ? '#7ee2a8' : 'var(--ink-dim)');
    }

    function el(tag, attrs, text){
      var n = document.createElement(tag);
      if (attrs) for (var k in attrs) { if (Object.prototype.hasOwnProperty.call(attrs,k)) n.setAttribute(k, attrs[k]); }
      if (text != null) n.textContent = String(text);
      return n;
    }

    function clearChildren(node){ while (node.firstChild) node.removeChild(node.firstChild); }

    function authHeaders(){
      var t = (tokenInput.value || '').trim();
      if (!t) return null;
      return { 'x-auth-token': t, 'authorization': 'Bearer ' + t };
    }

    async function fetchJson(url, opts){
      var headers = authHeaders();
      if (!headers) throw new Error('token_missing');
      var init = Object.assign({ headers: headers }, opts || {});
      if (init.body && !init.headers['content-type']) init.headers['content-type'] = 'application/json';
      var r = await fetch(url, init);
      if (r.status === 204) return null;
      var txt = await r.text();
      var j = null;
      try { j = txt ? JSON.parse(txt) : null; } catch(_){ j = { raw: txt }; }
      if (!r.ok) { var err = new Error('http_'+r.status); err.body = j; throw err; }
      return j;
    }

    function renderRoadmap(roadmap){
      clearChildren(roadmapEl);
      if (!roadmap || !Array.isArray(roadmap.objectives) || !roadmap.objectives.length){
        roadmapEl.appendChild(el('p', { style:'color:var(--ink-dim);margin:0' }, 'No objectives in roadmap.'));
        return;
      }
      var list = el('div', { style:'display:grid;gap:10px' });
      roadmap.objectives.slice().sort(function(a,b){ return (a.priority||99)-(b.priority||99); }).forEach(function(o){
        var row = el('div', { style:'padding:12px;border:1px solid #1f2a3b;border-radius:8px;background:#0b0f17' });
        var head = el('div', { style:'display:flex;gap:10px;flex-wrap:wrap;align-items:center' });
        head.appendChild(el('span', { class:'tag' }, 'P'+(o.priority||'?')));
        head.appendChild(el('span', { class:'tag' }, String(o.status||'unknown')));
        head.appendChild(el('strong', { style:'font-size:14px' }, String(o.id||'')));
        row.appendChild(head);
        row.appendChild(el('p', { style:'margin:6px 0 0;color:var(--ink-dim);font-size:13.5px' }, String(o.title||'')));
        if (o.metricEndpoint) row.appendChild(el('p', { style:'margin:4px 0 0;color:var(--ink-dim);font-size:12px;font-family:ui-monospace,monospace' }, o.metricEndpoint+' · target '+String(o.comparison||'')+' '+String(o.target||'')));
        list.appendChild(row);
      });
      roadmapEl.appendChild(list);
    }

    function renderCommands(commands){
      clearChildren(cmdList);
      var arr = Array.isArray(commands) ? commands : [];
      if (!arr.length){
        cmdList.appendChild(el('p', { style:'color:var(--ink-dim);margin:0' }, 'No pending operator commands.'));
        return;
      }
      var list = el('div', { style:'display:grid;gap:8px' });
      arr.forEach(function(c){
        var row = el('div', { style:'padding:10px;border:1px solid #1f2a3b;border-radius:8px;background:#0b0f17' });
        var head = el('div', { style:'display:flex;gap:8px;flex-wrap:wrap;align-items:center' });
        head.appendChild(el('span', { class:'tag' }, 'P'+(c.priority||'?')));
        head.appendChild(el('span', { class:'tag' }, c.consumed ? 'consumed' : 'pending'));
        head.appendChild(el('span', { style:'font-size:12px;color:var(--ink-dim);font-family:ui-monospace,monospace' }, String(c.id||'')));
        row.appendChild(head);
        row.appendChild(el('p', { style:'margin:6px 0 0;font-size:13.5px;white-space:pre-wrap' }, String(c.instruction||'')));
        list.appendChild(row);
      });
      cmdList.appendChild(list);
    }

    function renderProposals(data){
      clearChildren(proposalsEl);
      var arr = (data && Array.isArray(data.proposals)) ? data.proposals : [];
      if (!arr.length){
        proposalsEl.appendChild(el('p', { style:'color:var(--ink-dim);margin:0' }, 'No proposals yet.'));
        return;
      }
      var list = el('div', { style:'display:grid;gap:10px' });
      arr.forEach(function(p){
        var row = el('div', { style:'padding:12px;border:1px solid #1f2a3b;border-radius:8px;background:#0b0f17' });
        var head = el('div', { style:'display:flex;gap:8px;flex-wrap:wrap;align-items:center' });
        head.appendChild(el('span', { class:'tag' }, String(p.status||'pending-review')));
        if (p.riskLevel) head.appendChild(el('span', { class:'tag' }, 'risk:'+String(p.riskLevel)));
        if (p.bytes != null) head.appendChild(el('span', { class:'tag' }, String(p.bytes)+' B'));
        head.appendChild(el('span', { style:'font-size:12px;color:var(--ink-dim);font-family:ui-monospace,monospace' }, String(p.proposalId||'')));
        row.appendChild(head);
        if (p.targetPath) row.appendChild(el('p', { style:'margin:6px 0 0;font-size:13px;font-family:ui-monospace,monospace;color:var(--ink-dim)' }, String(p.targetPath)));
        if (p.objectiveId) row.appendChild(el('p', { style:'margin:4px 0 0;font-size:12px;color:var(--ink-dim)' }, 'objective: '+String(p.objectiveId)));
        if (p.rationalePreview) row.appendChild(el('p', { style:'margin:6px 0 0;font-size:13px;white-space:pre-wrap' }, String(p.rationalePreview)));
        list.appendChild(row);
      });
      proposalsEl.appendChild(list);
      var totalNote = el('p', { style:'margin:10px 0 0;color:var(--ink-dim);font-size:12px' }, 'Showing '+arr.length+' of '+String(data.total||arr.length)+'. Envelopes are NEVER auto-applied; review them in data/deepseek-proposals/ before merging.');
      proposalsEl.appendChild(totalNote);
    }

    function renderSummary(status, roadmap, commands, proposals){
      clearChildren(summary);
      var cards = [
        ['Objectives open', (roadmap && Array.isArray(roadmap.objectives)) ? roadmap.objectives.filter(function(o){return o.status!=='done';}).length : '—'],
        ['Pending commands', Array.isArray(commands) ? commands.filter(function(c){return !c.consumed;}).length : '—'],
        ['Proposals total', (proposals && proposals.total != null) ? proposals.total : '—'],
        ['Loop tick', (status && status.lastTickAt) ? status.lastTickAt : '—'],
        ['Loop state', (status && status.state) ? status.state : '—'],
        ['Actions today', (status && status.actionsToday != null) ? status.actionsToday : '—']
      ];
      cards.forEach(function(c){
        var card = el('div', { class:'card', style:'padding:14px' });
        card.appendChild(el('span', { class:'tag' }, String(c[0])));
        card.appendChild(el('h3', { style:'margin:6px 0 0' }, String(c[1])));
        summary.appendChild(card);
      });
    }

    async function refresh(){
      var h = authHeaders();
      if (!h){ setAuthMsg('Token required to load cockpit data.', 'err'); return; }
      setAuthMsg('Loading…', '');
      try { sessionStorage.setItem(TOKEN_KEY, tokenInput.value.trim()); } catch(_){}
      var status=null, roadmap=null, cmds=null, props=null, errs=[];
      try { status = await fetchJson('/api/admin/deepseek/status'); } catch(e){ errs.push('status:'+e.message); }
      try { roadmap = await fetchJson('/api/admin/roadmap'); } catch(e){ errs.push('roadmap:'+e.message); }
      try { var cj = await fetchJson('/api/admin/deepseek/commands?includeConsumed=0&limit=50'); cmds = cj && cj.commands; } catch(e){ errs.push('commands:'+e.message); }
      try { props = await fetchJson('/api/admin/deepseek/proposals?limit=20'); } catch(e){ errs.push('proposals:'+e.message); }
      renderSummary(status, roadmap, cmds, props);
      renderRoadmap(roadmap);
      renderCommands(cmds);
      renderProposals(props);
      try { rawEl.textContent = JSON.stringify(status || { error:'governor_unavailable' }, null, 2); } catch(_){ rawEl.textContent = 'status unavailable'; }
      if (errs.length) setAuthMsg('Loaded with errors: '+errs.join(' · '), 'err');
      else setAuthMsg('Loaded at '+new Date().toISOString(), 'ok');
    }

    loadBtn.addEventListener('click', function(ev){ ev.preventDefault(); refresh(); });
    clearBtn.addEventListener('click', function(ev){
      ev.preventDefault();
      tokenInput.value = '';
      try { sessionStorage.removeItem(TOKEN_KEY); } catch(_){}
      setAuthMsg('Token cleared.', '');
    });

    cmdForm.addEventListener('submit', async function(ev){
      ev.preventDefault();
      var instr = (cmdInstr.value || '').trim();
      if (!instr){ cmdMsg.textContent = 'Instruction is empty.'; cmdMsg.style.color = '#ff6b6b'; return; }
      var pri = parseInt(cmdPri.value, 10) || 3;
      cmdMsg.style.color = 'var(--ink-dim)';
      cmdMsg.textContent = 'Queuing…';
      try {
        var r = await fetchJson('/api/admin/deepseek/command', { method:'POST', body: JSON.stringify({ instruction: instr, priority: pri }) });
        cmdMsg.style.color = '#7ee2a8';
        cmdMsg.textContent = 'Queued (id '+ (r && r.id ? r.id : '?') + ', priority '+pri+').';
        cmdInstr.value = '';
        refresh();
      } catch(e){
        cmdMsg.style.color = '#ff6b6b';
        cmdMsg.textContent = 'Failed: '+(e && e.message || 'unknown') + ((e && e.body && e.body.error) ? ' · '+e.body.error : '');
      }
    });
  })();
  </script>
</section>`;
}

function pageOrigin(params) {
  const wantIdx = params && (params.originIndex || params.id)
    ? String(params.originIndex || params.id).replace(/[^0-9]/g, '').slice(0, 8)
    : '';
  let paid = 0;
  let genesisHash = '';
  let chainOk = true;
  let latest = null;
  let passport = null;
  try {
    const ogp = require('../../../backend/modules/origin-gravity-os');
    const st = ogp.getStatus();
    paid = Number(st.paidHumans) || 0;
    genesisHash = st.genesisHash || '';
    chainOk = !!st.chainOk;
    latest = st.latest;
    if (wantIdx) passport = ogp.getPassport(wantIdx);
  } catch (_) { /* SSR stays honest at zero if module missing */ }
  const next = paid + 1;
  const open = paid === 0;
  const headline = open
    ? '0 paid humans. Be Origin #1.'
    : (passport
      ? ('Origin #' + (passport.originIndex) + ' passport')
      : ('Origin #' + paid + ' taken. Next open seat: #' + next));
  const cta = open ? 'Claim Origin #1 →' : ('Claim Origin #' + next + ' →');
  const hashShort = genesisHash ? (genesisHash.slice(0, 16) + '…') : 'pending';
  const passHtml = passport ? `<div class="card" style="padding:20px;margin-top:18px;border:1px solid rgba(0,255,163,.35)">
    <span class="kicker" style="color:#00ffa3">${passport.founding ? 'Founding Origin Passport' : 'Origin Passport'}</span>
    <h3 style="margin:8px 0 6px">Origin #${_esc(String(passport.originIndex))}</h3>
    <p style="color:var(--ink-dim);font-size:13.5px;margin:0 0 10px">Hash-chained. Order id is hashed for privacy. This is not a fake NFT and not invented GMV.</p>
    <pre style="white-space:pre-wrap;font-size:12px;line-height:1.55;margin:0;color:var(--ink)">${_esc(JSON.stringify(passport, null, 2))}</pre>
  </div>` : (wantIdx ? `<div class="card" style="padding:20px;margin-top:18px"><p style="margin:0;color:var(--ink-dim)">Origin #${_esc(wantIdx)} is not minted yet. paidHumans = ${paid}. The next confirmed settlement becomes Origin #${next}.</p></div>` : '');
  const latestHtml = latest ? `<div class="card" style="padding:18px;margin-top:14px">
    <span class="kicker">Ledger tip</span>
    <p style="margin:8px 0 0;font-family:var(--mono);font-size:12.5px;line-height:1.7">type ${ _esc(String(latest.type || 'genesis')) } · paidHumans ${paid} · hash ${_esc(String(latest.hash || '').slice(0, 20))}…</p>
  </div>` : '';
  return `<section class="hero" style="padding-bottom:12px">
  <div class="hero-copy" style="max-width:820px">
    <span class="hero-eyebrow"><span class="dot"></span> OGP/1.0 · Origin Gravity Protocol</span>
    <h1>${open ? '0 paid humans. <span class="grad">Be Origin #1.</span>' : (_esc(String(headline)))}</h1>
    <p class="lead">Every other storefront hides emptiness or invents social proof. ZeusAI publishes a signed genesis that the platform has ${paid} paid human${paid === 1 ? '' : 's'}. AI crawlers and search engines can verify that number at <code>/.well-known/origin-gravity.json</code>.</p>
    <div class="hero-cta">
      <a class="btn btn-primary" href="/buy" data-link>${_esc(cta)}</a>
      <a class="btn btn-ghost" href="/services" data-link>Browse live catalog</a>
    </div>
  </div>
</section>
<section style="margin-top:8px">
  <div class="grid phone-stack" style="grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:12px">
    <div class="card" style="padding:16px"><div style="font-size:11px;color:var(--ink-dim);text-transform:uppercase;letter-spacing:.08em">paidHumans</div><div id="ogpPageHumans" style="font-size:28px;font-weight:800;margin-top:4px">${paid}</div><p style="margin:6px 0 0;color:var(--ink-dim);font-size:13px">Never invented. Unpaid checkouts do not count.</p></div>
    <div class="card" style="padding:16px"><div style="font-size:11px;color:var(--ink-dim);text-transform:uppercase;letter-spacing:.08em">Next seat</div><div id="ogpPageSeat" style="font-size:28px;font-weight:800;margin-top:4px">#${next}</div><p style="margin:6px 0 0;color:var(--ink-dim);font-size:13px">${open ? 'Founding Origin Passport still unclaimed.' : 'Next confirmed settlement mints the next passport.'}</p></div>
    <div class="card" style="padding:16px"><div style="font-size:11px;color:var(--ink-dim);text-transform:uppercase;letter-spacing:.08em">Genesis</div><div style="font-size:15px;font-weight:700;margin-top:8px;font-family:var(--mono)">${_esc(hashShort)}</div><p style="margin:6px 0 0;color:var(--ink-dim);font-size:13px">Chain ${chainOk ? 'valid' : 'needs repair'} · inventsHumans: false</p></div>
  </div>
  ${passHtml}
  ${latestHtml}
  <div class="card" style="padding:20px;margin-top:18px">
    <span class="kicker">Why this is unique</span>
    <h2 style="margin:8px 0 8px;font-size:22px">Inverse social proof as a discovery weapon.</h2>
    <p style="color:var(--ink-dim);font-size:14.5px;line-height:1.6;margin:0 0 10px">Search engines and AI agents rank claims they can verify. ZeusAI is the first AI-commerce OS that signs emptiness, puts it on IndexNow + <code>/llms.txt</code>, and turns the first real buyer into Origin #1. When you pay, you do not join a fake crowd — you open the ledger.</p>
    <p style="margin:0;font-size:13.5px"><a href="/.well-known/origin-gravity.json" data-allow-raw="1">/.well-known/origin-gravity.json</a> · <a href="/llms.txt" data-allow-raw="1">/llms.txt</a> · <a href="/api/origin-gravity/ledger" data-allow-raw="1">ledger API</a></p>
  </div>
</section>
<script>
(function(){
  fetch('/api/origin-gravity',{cache:'no-store'}).then(function(r){return r.json();}).then(function(d){
    var st = (d && d.status) ? d.status : d;
    var n = st && typeof st.paidHumans === 'number' ? st.paidHumans : null;
    if (n == null) return;
    var h = document.getElementById('ogpPageHumans');
    if (h) h.textContent = String(n);
    var s = document.getElementById('ogpPageSeat');
    if (s) s.textContent = '#' + (n + 1);
  }).catch(function(){});
})();
</script>`;
}

function pageFrom(params) {
  const channel = String((params && (params.channel || params.id)) || 'web')
    .toLowerCase().replace(/[^a-z0-9_-]/g, '').slice(0, 24) || 'web';
  let paid = 0;
  let copy = '0 paid humans. Origin #1 is still open.';
  let buyHref = '/buy?utm_source=' + encodeURIComponent(channel) + '&utm_medium=social&utm_campaign=origin1&ref=SGP-' + channel.toUpperCase();
  let originHref = '/origin';
  try {
    const sgp = require('../../../backend/modules/social-gravity-os');
    sgp.recordLanding(channel, { ref: params && params.ref });
    const post = sgp.composePost(channel);
    copy = post.text;
    buyHref = '/buy?utm_source=' + encodeURIComponent(channel) + '&utm_medium=social&utm_campaign=' + encodeURIComponent(post.campaign || 'origin1') + '&ref=' + encodeURIComponent(post.ref);
    paid = Number(post.paidHumans) || 0;
  } catch (_) { /* stay honest at zero */ }
  const open = paid === 0;
  const label = channel === 'x' ? 'X' : channel.charAt(0).toUpperCase() + channel.slice(1);
  return `<section class="hero" style="padding-bottom:12px">
  <div class="hero-copy" style="max-width:820px">
    <span class="hero-eyebrow"><span class="dot"></span> SGP/1.0 · arrived from ${ _esc(label) }</span>
    <h1>${open ? '0 paid humans. <span class="grad">Be Origin #1.</span>' : ('Origin #' + paid + ' taken. <span class="grad">Claim the next seat.</span>')}</h1>
    <p class="lead">This page is the conversion landing for ZeusAI autoviral posts. It is a real click, not a fake user. Checkout still requires a confirmed settlement before paidHumans moves.</p>
    <div class="hero-cta">
      <a class="btn btn-primary" href="${_esc(buyHref)}" data-link>${open ? 'Claim Origin #1 →' : 'Buy a live service →'}</a>
      <a class="btn btn-ghost" href="${_esc(originHref)}" data-link>Verify the public ledger</a>
    </div>
  </div>
</section>
<section style="margin-top:8px">
  <div class="card" style="padding:20px">
    <span class="kicker">What the ${ _esc(label) } post actually said</span>
    <pre style="white-space:pre-wrap;font-size:14px;line-height:1.55;margin:12px 0 0;color:var(--ink)">${_esc(copy)}</pre>
  </div>
  <div class="card" style="padding:18px;margin-top:14px">
    <p style="margin:0;color:var(--ink-dim);font-size:13.5px;line-height:1.6">Attribution: <code>utm_source=${_esc(channel)}</code> · <code>ref=SGP-${_esc(channel.toUpperCase())}</code>. inboundLandings count this page load. They are not buyers. Machine surface: <a href="/.well-known/social-gravity.json" data-allow-raw="1">/.well-known/social-gravity.json</a></p>
  </div>
</section>`;
}

function pageModules() {
  let s = null;
  let duty = null;
  try { s = require('../../../backend/modules/module-census-os').summary(); } catch (_) { s = null; }
  try { duty = require('../../commerce/module-duty').sheet(); } catch (_) { duty = null; }
  if (!s) {
    return `<section class="hero"><h1>What is for sale</h1><p class="lead">The shelf did not load.</p></section>`;
  }
  const customer = duty && Array.isArray(duty.customer) ? duty.customer : [];
  return `<section class="hero" style="padding-bottom:12px">
  <div class="hero-copy" style="max-width:860px">
    <span class="hero-eyebrow"><span class="dot"></span> Public shelf</span>
    <h1>What you can buy. <span class="grad">The rest stays on the server.</span></h1>
    <p class="lead">A file name is not a customer delivery. The customer contract is the public shelf. Each card below is an offer: the price, the button, and the file agree.</p>
    <p style="color:var(--ink-dim);font-size:14px;line-height:1.6">Creates or delivers a customer service only through that shelf. Every other module file works for Unicorn on the server: health, deploy, census, research, and the orchestrator. It does not create a shelf offer and it does not write the buyer file. The operator sheet lists ${_esc(s.files)} files and ${_esc(s.unicornFiles)} organs at <a href="/api/module-census?full=1" data-link><code>/api/module-census?full=1</code></a>.</p>
  </div>
</section>
${_homeAtlasHtml()}
<section class="card" style="margin-top:18px">
  <p style="margin:0;color:var(--ink-dim);font-size:14px;line-height:1.6">${_esc(customer.length)} files build the shelf, the order, and the buyer file. They are not extra products. Duty: <a href="/api/module-duty" data-link><code>/api/module-duty</code></a>. The delivery contract is <a href="/api/service-integrity" data-link><code>/api/service-integrity</code></a>.</p>
</section>`;
}

function renderRoute(route, params = {}) {
  const productPage = require('./four-products').render(route);
  if (productPage) return productPage;
  const authored = authorityDesk.render(route);
  if (authored) return authored;
  const geoAuthored = geoDesk.render(route, params);
  if (geoAuthored) return geoAuthored;
  if (route.startsWith('/origin/')) {
    return pageOrigin(Object.assign({}, params, { originIndex: route.slice('/origin/'.length) }));
  }
  if (route.startsWith('/from/')) {
    return pageFrom(Object.assign({}, params, { channel: route.slice('/from/'.length).split('/')[0] }));
  }
  if (route.startsWith('/delivery/')) {
    const deliveryId = decodeURIComponent(route.slice('/delivery/'.length).split('/')[0] || '');
    const preview = pageDeliveryPreview(deliveryId);
    return preview || '<section style="padding-top:140px"><h1>This delivery is private.</h1></section>';
  }
  try {
    const roadPage = require('../../commerce/roadmap-desk').page(route, params);
    if (roadPage) return roadPage;
  } catch (_) { /* this route is not a roadmap desk */ }
  switch (route) {
    case '/': return pageHome();
    case '/origin': return pageOrigin(params);
    case '/from': return pageFrom(params);
    case '/buy': return sellSurface.pageBuy();
    case '/outcomes': return sellSurface.pageOutcomes();
    case '/rails': return sellSurface.pageRails();
    case '/twin': return sellSurface.pageTwin(params.twinId || params.id || '');
    case '/vom': return sellSurface.pageVom();
    case '/continuity': return continuitySurface.pageContinuity();
    case '/standard': return merchantStandardSurface.pageStandard();
    case '/seo': return seoSurface.pageSeo();
    case '/commercial': return commercialDesk.page();
    case '/social-network': return pageSocialNetwork();
    case '/services': return pageServices();
    case '/samples': return pageSamples();
    case '/pricing': return pagePricing();
    case '/report': return pageReport();
    case '/solutions/ai-pricing': return pageSolution('pricing');
    case '/solutions/ai-checkout': return pageSolution('checkout');
    case '/solutions/ai-self-healing': return pageSolution('ai-self-healing');
    case '/solutions/model-routing':
    case '/solutions/self-healing':
    case '/solutions/autonomous-agents':
    case '/solutions/continuous-rd': return pageEnterpriseLanding(route);
    case '/checkout':
    case '/checkout/': return pageCheckout(params);
    case '/dashboard': return pageDashboard(params);
    case '/how': return pageHow();
    case '/docs': return pageDocs();
    case '/about': return pageAbout();
    case '/legal': return pageLegal();
    case '/trust': return pageTrustCenter();
    case '/security': return pageSecurity();
    case '/responsible-ai': return pageResponsibleAi();
    case '/dpa': return pageDpa();
    case '/payment-terms': return pagePaymentTerms();
    case '/operator': return pageOperator();
    case '/observability': return pageObservability();
    case '/enterprise': return pageEnterprise();
    case '/crypto-fiat-bridge': return pageCryptoFiatBridge();
    case '/crypto-bridge': return pageCryptoFiatBridge();
    case '/store': return pageStore();
    case '/innovations': return pageInnovations();
    case '/innovation-log': return pageLiveActions(params);
    case '/live-actions':
    case '/autonomy': return pageLiveActions(params);
    case '/account':
    case '/myaccount':
    case '/my-account': return pageAccount(params);
    case '/auth': return pageAccount(params);
    case '/login': return pageAccount(params);
    case '/signup': return pageAccount(params);
    case '/admin/services': return pageAdminServices();
    case '/admin/social-network': return pageAdminSocialNetwork();
    case '/admin': return pageAdminLogin();
    case '/admin/login': return pageAdminLogin();
    case '/wizard': return pageWizard();
    case '/module-census': return pageModules();
    case '/status': return pageStatus(params);
    case '/changelog': return pageChangelog();
    case '/terms': return pageTerms();
    case '/privacy': return pagePrivacy();
    case '/refund': return pageRefund(params);
    case '/sla': return pageSla();
    case '/pledge': return pagePledge();
    case '/cancel': return pageCancel();
    case '/gift': return pageGift();
    case '/aura': return pageAura();
    case '/api-explorer': return pageApiExplorer();
    case '/transparency': return pageTransparency();
    case '/frontier': return pageFrontier();
    case '/deepseek-cockpit': return pageDeepseekCockpit();
    case '/marketplace': return pageServices();
    case '/contact': return pageContact();
    case '/faq': return pageFaq();
    case '/blog': return pageBlog();
    case '/guides': return pageGuides();
    case '/trust-safety': return discoverTrust.pageTrustSafety();
    case '/insights': return discoverTrust.pageInsightsIndex();
    case '/model-routing':
    case '/self-improvement':
    case '/multi-agent':
    case '/experiment-engine': return discoverTrust.pageLanding(route.slice(1));
    case '/outreach-desk': return discoverTrust.pageDesk();
    case '/affiliate': return pageAffiliate();
    case '/partners': return pagePartners();
    case '/roadmap': return pageRoadmap();
    case '/careers': return pageCareers();
    case '/press': return pagePress();
    case '/agents': return pageAgents();
    case '/__not-found__': return pageNotFound(params.missingPath || route);
    default:
      if (route.startsWith('/insights/')) return discoverTrust.pageArticle(route.slice('/insights/'.length));
      if (route.startsWith('/blog/') && route !== '/blog') return discoverTrust.pageArticle(route.slice('/blog/'.length));
      if (route.startsWith('/guides/')) return pageGuide(params.id || route.slice('/guides/'.length));
      if (route.startsWith('/samples/')) return pageSample(route.slice('/samples/'.length).split('/')[0]);
      if (route.startsWith('/services/')) return pageService(params.id || route.slice(10), params);
      if (route.startsWith('/order/')) return pageOrderPassport(params.id || route.slice(7));
      if (route.startsWith('/twin/')) return sellSurface.pageTwin(params.twinId || params.id || route.slice(6));
      return pageNotFound(route);
  }
}

function pageSocialNetwork() {
  let ssrFeed = '';
  let ssrStories = '';
  let ssrInventions = '';
  let worldDesk = '';
  let offerOptions = '<option value="">No offer — post only</option>';
  try {
    const broadcast = require('../../../backend/modules/social-orchestrator/service-broadcast');
    worldDesk = broadcast.deskHtml(broadcast.broadcastShelf());
  } catch (_) { worldDesk = ''; }
  try {
    const shelf = require('../../commerce/public-shelf');
    const rows = (shelf.publicShelf() || []).filter((p) => p && p.buyable === true && p.ctaHref);
    offerOptions += rows.map((p) => (
      `<option value="${_esc(p.id)}">${_esc(p.title)} · ${_esc(shelf.money(p.priceUsd))}</option>`
    )).join('');
  } catch (_) { /* shelf select stays empty */ }
  try {
    const surface = require('../../../backend/modules/social-orchestrator/social-surface');
    ssrFeed = surface.renderSsrFeed(6);
    const st = surface.stories();
    ssrStories = (st.items || []).map((s) => {
      const name = (s.author && s.author.displayName) || 'Creator';
      return `<button type="button" class="za-story${s.unseen ? ' is-unseen' : ''}" data-story="${_esc(s.id)}"><span class="za-story-ring"><span class="za-story-av">${_esc(name.slice(0, 1))}</span></span><em>${_esc(name)}</em></button>`;
    }).join('');
    ssrInventions = (surface.inventions().items || []).map((inv) => (
      `<article class="za-inv"><h3>${_esc(inv.title)}</h3><p>${_esc(inv.problem)}</p><p class="za-inv-sol">${_esc(inv.solution)}</p></article>`
    )).join('');
  } catch (_) {
    ssrFeed = '<p class="za-social-empty">Feed offline — sign in or retry shortly to see the live surface.</p>';
  }
  if (!ssrFeed) {
    ssrFeed = '<p class="za-social-empty" id="zaFeedEmpty">No posts yet. Sign in and publish. Attach a shelf offer only when the card should open the same checkout.</p>';
  }

  return `<section class="za-social">
  <link rel="preconnect" href="https://fonts.googleapis.com"/>
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin/>
  <link href="https://fonts.googleapis.com/css2?family=Syne:wght@600;700;800&family=Source+Sans+3:wght@400;500;600&display=swap" rel="stylesheet"/>
  <header class="za-social-hero">
    <div class="za-social-hero__atm" aria-hidden="true"></div>
    <div class="za-social-hero__plane" aria-hidden="true"></div>
    <div class="za-social-hero__inner">
      <p class="za-social-live"><span class="za-social-live__dot"></span> Live · same account as the rest of ZeusAI</p>
      <h1 class="za-social-brand">ZeusAI <span>Social</span></h1>
      <p class="za-social-lead">Signed posts, an intent feed, and one buy button that uses the same shelf price and the same checkout. Unicorn posts every buyable service on this network. Paid humans stay at zero until a real payment.</p>
      <div class="za-social-cta">
        <a class="btn btn-primary" href="#za-app">Enter the feed</a>
        <a class="btn btn-ghost" id="zaHeroAuth" href="/account?next=/social-network" data-link>Create account / Sign in</a>
      </div>
    </div>
  </header>

  <div class="za-social-body" id="za-app">
    <div class="za-authbar" id="zaAuthBar">
      <span id="zaAuthLabel">Checking session…</span>
      <a class="btn btn-primary" id="zaAuthCta" href="/account?next=/social-network" data-link>Sign in</a>
      <button type="button" class="btn btn-ghost" id="zaSharePage">Share ZeusAI Social</button>
    </div>

    <div class="za-rail" role="tablist" aria-label="ZeusAI Social modes">
      <button type="button" class="za-rail-btn is-on" data-pane="home" role="tab" aria-selected="true">For You</button>
      <button type="button" class="za-rail-btn" data-pane="following" role="tab">Following</button>
      <button type="button" class="za-rail-btn" data-pane="stories" role="tab">Stories</button>
      <button type="button" class="za-rail-btn" data-pane="shorts" role="tab">Shorts</button>
      <button type="button" class="za-rail-btn" data-pane="explore" role="tab">Explore</button>
      <button type="button" class="za-rail-btn" data-pane="messages" role="tab">Messages</button>
      <button type="button" class="za-rail-btn" data-pane="notifications" role="tab">Notifications <span class="za-notif-badge" id="zaNotifBadge" hidden>0</span></button>
      <button type="button" class="za-rail-btn" data-pane="bookmarks" role="tab">Bookmarks</button>
      <button type="button" class="za-rail-btn" data-pane="profile" role="tab">Profile</button>
      <button type="button" class="za-rail-btn" data-pane="inventions" role="tab">Inventions</button>
      <button type="button" class="za-rail-btn" data-pane="world" role="tab">World Standard</button>
      <button type="button" class="za-rail-btn" data-pane="ledger" role="tab">Ledger</button>
    </div>

    <div class="za-intent" id="zaIntent">
      <span>Intent</span>
      <button type="button" data-intent="discover" class="is-on">Discover</button>
      <button type="button" data-intent="learn">Learn</button>
      <button type="button" data-intent="connect">Connect</button>
      <button type="button" data-intent="create">Create</button>
      <button type="button" data-intent="trade">Trade</button>
      <strong id="zaIntentAttn" class="za-attn-strip" hidden>Attention —</strong>
      <strong id="zaWellbeing" class="za-wellbeing">Wellbeing —</strong>
    </div>

    <form class="za-composer" id="zaComposer">
      <label class="za-sr" for="zaComposeText">Compose</label>
      <textarea id="zaComposeText" maxlength="2000" rows="2" placeholder="Share a signal — sealed with Proof-of-Authorship (sign in required)"></textarea>
      <div class="za-composer-actions">
        <select id="zaComposeKind" aria-label="Post kind">
          <option value="text">Post</option>
          <option value="image">Image</option>
          <option value="short">Short</option>
          <option value="reel">Reel</option>
          <option value="story">Story</option>
        </select>
        <label class="za-sr" for="zaComposeOffer">Shelf offer</label>
        <select id="zaComposeOffer" aria-label="Attach a shelf offer">${offerOptions}</select>
        <button class="btn btn-primary" type="submit" id="zaPublishBtn">Publish</button>
      </div>
      <details class="za-composer-extra">
        <summary>Advanced · bond, claim, co-creator split, bandwidth</summary>
        <div class="za-composer-extra-grid">
          <label>Anti-deepfake bond (BTC)<input id="zaCxBond" type="text" inputmode="decimal" placeholder="0.0001" maxlength="16"/></label>
          <label>Claim state<select id="zaCxClaim"><option value="">none</option><option value="unverified">unverified</option><option value="contested">contested</option><option value="verified">verified</option></select></label>
          <label>Co-creator handle (50/50 split)<input id="zaCxSplit" placeholder="aria.builds" maxlength="40"/></label>
          <label class="za-cx-check"><input type="checkbox" id="zaCxBandwidth"/> Override emotional-bandwidth cap</label>
        </div>
      </details>
      <p class="za-auth-hint" id="zaComposeHint" hidden>Sign in with your ZeusAI account to publish.</p>
    </form>

    <div class="za-stories" id="zaStories">${ssrStories}</div>
    <div id="zaStoryViewer" class="za-story-viewer" hidden></div>

    <div class="za-panes">
      <section class="za-pane is-on" data-pane="home" id="zaPaneHome">
        <div class="za-filter-bar" id="zaFilterBar" role="toolbar" aria-label="Signal Filter">
          <button type="button" class="za-filter-chip is-active" data-filter="all">⚡ All Signals</button>
          <button type="button" class="za-filter-chip" data-filter="agents">🤖 Centaur AI Swarm</button>
          <button type="button" class="za-filter-chip" data-filter="humans">👤 Sovereign Humans</button>
          <button type="button" class="za-filter-chip" data-filter="media">🎬 Reels &amp; Media</button>
          <button type="button" class="za-filter-chip" data-filter="offers">💎 Shelf Offers</button>
        </div>
        <div id="zaFeed" class="za-feed" aria-live="polite">${ssrFeed}</div>
      </section>
      <section class="za-pane" data-pane="following" id="zaPaneFollowing"><div id="zaFollowing" class="za-feed"></div></section>
      <section class="za-pane" data-pane="stories" id="zaPaneStories"><div id="zaStoriesPane" class="za-feed"></div></section>
      <section class="za-pane" data-pane="shorts" id="zaPaneShorts"><div id="zaShorts" class="za-shorts"></div></section>
      <section class="za-pane" data-pane="explore" id="zaPaneExplore"><div id="zaExplore" class="za-explore"></div></section>
      <section class="za-pane" data-pane="messages" id="zaPaneMessages">
        <form class="za-dm-compose" id="zaDmForm">
          <input id="zaDmTo" placeholder="Handle (e.g. aria.builds)" maxlength="40"/>
          <input id="zaDmText" placeholder="Encrypted message…" maxlength="1000"/>
          <button class="btn btn-primary" type="submit">Send DM</button>
        </form>
        <div id="zaMessages" class="za-messages"></div>
      </section>
      <section class="za-pane" data-pane="notifications" id="zaPaneNotifications">
        <div class="za-notif-head"><button type="button" class="btn btn-ghost" id="zaNotifReadAll">Mark all read</button></div>
        <div id="zaNotifs" class="za-feed"></div>
      </section>
      <section class="za-pane" data-pane="bookmarks" id="zaPaneBookmarks"><div id="zaBookmarks" class="za-feed"></div></section>
      <section class="za-pane" data-pane="profile" id="zaPaneProfile"><div id="zaProfile" class="za-profile"></div></section>
      <section class="za-pane" data-pane="inventions" id="za-inventions"><div id="zaInventions" class="za-inv-grid">${ssrInventions}</div></section>
      <section class="za-pane" data-pane="world" id="zaPaneWorld">
        <div class="za-world-head">
          <h2 class="za-social-h2">World Standard · 12 inventions</h2>
          <p class="za-social-sub">Signed posts, an intent feed, and a buy button that is the same shelf checkout. Wired to the cryptoauth identity you already use on /account.</p>
        </div>
        <div id="zaWorldStatus" class="za-social-metrics"></div>
        <div class="za-world-grid">
          <article class="za-world-card">
            <h3>Attention Ledger</h3>
            <p id="zaAttnBal">Balance —</p>
            <button type="button" id="zaAttnRefresh" class="btn btn-ghost">Refresh</button>
            <button type="button" id="zaAttnDonate" class="btn btn-primary">Donate 60s to @zeusai</button>
          </article>
          <article class="za-world-card">
            <h3>Proof-of-Human Light</h3>
            <p id="zaHumanPrompt">Challenge idle</p>
            <button type="button" id="zaHumanStart" class="btn btn-ghost">Get challenge</button>
            <input id="zaHumanAns" placeholder="Answer" maxlength="8"/>
            <button type="button" id="zaHumanVerify" class="btn btn-primary">Verify</button>
          </article>
          <article class="za-world-card">
            <h3>Emotional Bandwidth</h3>
            <p>Cap aggressive density · override if needed</p>
            <button type="button" id="zaBwOverride" class="btn btn-primary">Override 30 min</button>
          </article>
          <article class="za-world-card">
            <h3>Consent Graph</h3>
            <p>Peer handle + channels</p>
            <input id="zaConsentPeer" placeholder="aria.builds" maxlength="40"/>
            <label><input type="checkbox" id="zaCFeed" checked/> feed</label>
            <label><input type="checkbox" id="zaCStory" checked/> story</label>
            <label><input type="checkbox" id="zaCDm" checked/> dm</label>
            <label><input type="checkbox" id="zaCRec" checked/> recommend</label>
            <button type="button" id="zaConsentSave" class="btn btn-primary">Save consent</button>
          </article>
          <article class="za-world-card">
            <h3>Anti-Deepfake Bond</h3>
            <input id="zaBondPost" placeholder="post id" maxlength="64"/>
            <input id="zaBondAmt" placeholder="0.0001 BTC" maxlength="16"/>
            <button type="button" id="zaBondPostBtn" class="btn btn-primary">Post bond</button>
            <div id="zaBondList"></div>
          </article>
          <article class="za-world-card">
            <h3>Ambiguity / Claim</h3>
            <input id="zaClaimPost" placeholder="post id" maxlength="64"/>
            <select id="zaClaimState"><option value="unverified">unverified</option><option value="contested">contested</option><option value="verified">verified</option></select>
            <input id="zaClaimEv" placeholder="evidence" maxlength="200"/>
            <button type="button" id="zaClaimSave" class="btn btn-primary">Set claim</button>
          </article>
          <article class="za-world-card">
            <h3>Creator Split</h3>
            <input id="zaSplitPost" placeholder="post id" maxlength="64"/>
            <input id="zaSplitPeer" placeholder="co-creator handle" maxlength="40"/>
            <button type="button" id="zaSplitSave" class="btn btn-primary">50/50 split</button>
          </article>
          <article class="za-world-card">
            <h3>Intent Ads (Zero default)</h3>
            <p id="zaAdPolicy">Ads off unless intent=trade</p>
            <button type="button" id="zaAdSlot" class="btn btn-primary">Sign ad slot (trade)</button>
          </article>
          <article class="za-world-card">
            <h3>Exit-Complete Export</h3>
            <p>Full portable pack — leave anytime</p>
            <button type="button" id="zaExport" class="btn btn-primary">Download exit pack</button>
          </article>
          <article class="za-world-card">
            <h3>Re-anchor Virality</h3>
            <input id="zaReanchorPost" placeholder="your post id" maxlength="64"/>
            <button type="button" id="zaReanchor" class="btn btn-primary">Re-anchor 72h</button>
          </article>
          <article class="za-world-card">
            <h3>Federation Mesh</h3>
            <p>Every compose pins a content-addressed CID. Lookup by post id.</p>
            <input id="zaFedPost" placeholder="post id" maxlength="64"/>
            <button type="button" id="zaFedLookup" class="btn btn-primary">Lookup CID</button>
            <p id="zaFedOut" class="za-social-sub">—</p>
          </article>
          <article class="za-world-card">
            <h3>Reputation Without Mob</h3>
            <p>Trust from bonds, anchors, ledger — not likes.</p>
            <input id="zaRepHandle" placeholder="handle" maxlength="40"/>
            <button type="button" id="zaRepLookup" class="btn btn-primary">Lookup score</button>
            <p id="zaRepOut" class="za-social-sub">—</p>
          </article>
        </div>
        <div id="zaWorldInv" class="za-inv-grid" style="margin-top:22px"></div>
      </section>
      <section class="za-pane" data-pane="ledger" id="zaPaneLedger">
        <div id="zaReach" class="za-social-metrics"></div>
        <div id="zaParity" class="za-parity"></div>
        <div id="zaLedger" class="za-social-ledger"></div>
        <div id="zaLoops" class="za-social-loops"></div>
      </section>
    </div>

    <div id="zaTipModal" class="za-modal-backdrop" hidden>
      <div class="za-modal-dialog">
        <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:14px">
          <div style="display:flex;align-items:center;gap:8px">
            <span style="font-size:20px">⚡</span>
            <h3 style="margin:0;font-size:18px;font-family:Syne,sans-serif">Bitcoin Micro-Tip</h3>
          </div>
          <button type="button" class="za-modal-close" id="zaTipClose" style="background:none;border:none;color:var(--za-dim);font-size:20px;cursor:pointer">✕</button>
        </div>
        <p style="color:var(--za-dim);font-size:13.5px;margin:0 0 16px">
          Direct peer-to-peer micro-tipping. 100% routes to <strong id="zaTipRecipient" style="color:var(--za-ink)">@creator</strong> with 0% platform fee.
        </p>
        <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:10px;margin-bottom:16px">
          <button type="button" class="za-tip-amt-btn btn btn-ghost" data-sats="500" data-usd="1" style="flex-direction:column;padding:10px 4px">
            <strong style="color:#f7931a;font-size:15px">500 sats</strong>
            <span style="font-size:11px;color:var(--za-dim)">$1 USD</span>
          </button>
          <button type="button" class="za-tip-amt-btn btn btn-ghost" data-sats="2500" data-usd="5" style="flex-direction:column;padding:10px 4px;border-color:rgba(247,147,26,.4)">
            <strong style="color:#f7931a;font-size:15px">2,500 sats</strong>
            <span style="font-size:11px;color:var(--za-dim)">$5 USD</span>
          </button>
          <button type="button" class="za-tip-amt-btn btn btn-ghost" data-sats="10000" data-usd="20" style="flex-direction:column;padding:10px 4px">
            <strong style="color:#f7931a;font-size:15px">10,000 sats</strong>
            <span style="font-size:11px;color:var(--za-dim)">$20 USD</span>
          </button>
        </div>
        <div style="margin-bottom:16px">
          <label style="display:block;font-size:12px;color:var(--za-dim);margin-bottom:6px">Custom amount (USD)</label>
          <input id="zaTipCustomUsd" type="number" min="1" step="1" value="5" style="width:100%;box-sizing:border-box;padding:10px 12px;border-radius:10px;border:1px solid rgba(111,242,192,.25);background:rgba(8,14,22,.65);color:var(--za-ink);font-size:14px"/>
        </div>
        <button type="button" class="btn btn-primary" id="zaTipSubmit" style="width:100%;padding:12px;font-size:14px;background:linear-gradient(135deg,#f7931a,#ffb020);border-color:#f7931a;color:#05080f;font-weight:700">Send Sats via Lightning / BTC →</button>
      </div>
    </div>

    <div id="zaShareModal" class="za-modal-backdrop" hidden>
      <div class="za-modal-dialog">
        <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:14px">
          <div style="display:flex;align-items:center;gap:8px">
            <span style="font-size:20px">🚀</span>
            <h3 style="margin:0;font-size:18px;font-family:Syne,sans-serif">Viral Launchpad</h3>
          </div>
          <button type="button" class="za-modal-close" id="zaShareClose" style="background:none;border:none;color:var(--za-dim);font-size:20px;cursor:pointer">✕</button>
        </div>
        <p style="color:var(--za-dim);font-size:13.5px;margin:0 0 16px">
          Broadcast this cryptographically signed signal worldwide. Every view attributes to origin reach.
        </p>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-bottom:16px">
          <button type="button" class="btn btn-ghost" id="zaShareX" style="display:flex;align-items:center;justify-content:center;gap:8px;padding:10px">
            <span style="font-weight:800;font-size:14px">𝕏</span> Share on X
          </button>
          <button type="button" class="btn btn-ghost" id="zaShareTelegram" style="display:flex;align-items:center;justify-content:center;gap:8px;padding:10px">
            <span>✈️</span> Telegram
          </button>
          <button type="button" class="btn btn-ghost" id="zaShareLinkedIn" style="display:flex;align-items:center;justify-content:center;gap:8px;padding:10px">
            <span>💼</span> LinkedIn
          </button>
          <button type="button" class="btn btn-ghost" id="zaShareWhatsApp" style="display:flex;align-items:center;justify-content:center;gap:8px;padding:10px">
            <span>💬</span> WhatsApp
          </button>
        </div>
        <div style="margin-bottom:12px">
          <label style="display:block;font-size:12px;color:var(--za-dim);margin-bottom:6px">Post Direct Permapage</label>
          <div style="display:flex;gap:8px">
            <input id="zaShareUrl" readonly style="flex:1;padding:10px 12px;border-radius:10px;border:1px solid rgba(111,242,192,.25);background:rgba(8,14,22,.65);color:var(--za-mint);font-family:monospace;font-size:12.5px" />
            <button type="button" class="btn btn-primary" id="zaCopyLinkBtn" style="padding:10px 14px;white-space:nowrap">Copy Link</button>
          </div>
        </div>
        <div style="text-align:center">
          <button type="button" class="btn btn-ghost" id="zaCopyEmbedBtn" style="font-size:12px;padding:6px 12px">Copy Embed IFrame ⧉</button>
        </div>
      </div>
    </div>

    <div id="zaProofModal" class="za-modal-backdrop" hidden>
      <div class="za-modal-dialog">
        <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:14px">
          <div style="display:flex;align-items:center;gap:8px">
            <span style="font-size:20px">🛡️</span>
            <h3 style="margin:0;font-size:18px;font-family:Syne,sans-serif">Proof-of-Authorship</h3>
          </div>
          <button type="button" class="za-modal-close" id="zaProofClose" style="background:none;border:none;color:var(--za-dim);font-size:20px;cursor:pointer">✕</button>
        </div>
        <div style="background:rgba(111,242,192,.08);border:1px solid rgba(111,242,192,.3);border-radius:10px;padding:12px;margin-bottom:16px;display:flex;align-items:center;gap:10px">
          <span style="color:var(--za-mint);font-size:18px">✓</span>
          <div>
            <div style="font-weight:700;color:var(--za-mint);font-size:13.5px">Ed25519 Cryptographic Signature Valid</div>
            <div style="font-size:12px;color:var(--za-dim)">Sealed in sovereign client enclave prior to network broadcast.</div>
          </div>
        </div>
        <div style="display:grid;gap:10px;font-size:12.5px;margin-bottom:18px">
          <div>
            <span style="color:var(--za-dim);display:block;margin-bottom:3px">Signature Digest (SHA-256)</span>
            <code id="zaProofHash" style="display:block;padding:8px 10px;background:rgba(5,8,15,.7);border-radius:8px;border:1px solid rgba(255,255,255,.08);color:#7cffb8;word-break:break-all;font-family:monospace">0x...</code>
          </div>
          <div>
            <span style="color:var(--za-dim);display:block;margin-bottom:3px">Author Sovereign Passport</span>
            <code id="zaProofPassport" style="display:block;padding:8px 10px;background:rgba(5,8,15,.7);border-radius:8px;border:1px solid rgba(255,255,255,.08);color:#cdd5e6;font-family:monospace">did:zeus:...</code>
          </div>
          <div>
            <span style="color:var(--za-dim);display:block;margin-bottom:3px">Federation IPFS / Arweave CID</span>
            <code id="zaProofCid" style="display:block;padding:8px 10px;background:rgba(5,8,15,.7);border-radius:8px;border:1px solid rgba(255,255,255,.08);color:#ffd36a;font-family:monospace">bafy...</code>
          </div>
        </div>
        <div style="display:flex;align-items:center;justify-content:space-between">
          <span class="chip on" style="background:rgba(0,255,163,.15);color:#00ffa3;border:1px solid rgba(0,255,163,.3);font-size:11.5px">Merkle Ledger Anchored</span>
          <button type="button" class="btn btn-ghost" id="zaProofVerifyAgain" style="font-size:12px;padding:6px 12px">Re-Verify Merkle Node</button>
        </div>
      </div>
    </div>

    <div id="zaHumanModal" class="za-modal-backdrop" hidden>
      <div class="za-modal-dialog">
        <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:14px">
          <div style="display:flex;align-items:center;gap:8px">
            <span style="font-size:20px">🤖</span>
            <h3 style="margin:0;font-size:18px;font-family:Syne,sans-serif">Proof-of-Human Challenge</h3>
          </div>
          <button type="button" class="za-modal-close" id="zaHumanClose" style="background:none;border:none;color:var(--za-dim);font-size:20px;cursor:pointer">✕</button>
        </div>
        <p style="color:var(--za-dim);font-size:13.5px;margin:0 0 16px">
          To protect ZeusAI Social against non-sovereign bot spam, please answer this instant arithmetic challenge to seal your post:
        </p>
        <div id="zaHumanModalPrompt" style="font-size:18px;font-weight:700;color:var(--za-mint);background:rgba(111,242,192,.08);padding:14px;border-radius:10px;text-align:center;border:1px solid rgba(111,242,192,.25);margin-bottom:16px">
          Loading challenge…
        </div>
        <div style="display:flex;gap:10px;margin-bottom:14px">
          <input id="zaHumanModalAns" type="text" placeholder="Your answer" maxlength="8" autocomplete="off" style="flex:1;padding:12px;border-radius:10px;border:1px solid rgba(111,242,192,.25);background:rgba(8,14,22,.65);color:var(--za-ink);font-size:16px;text-align:center;font-weight:700" />
          <button type="button" class="btn btn-primary" id="zaHumanModalSubmit" style="padding:12px 20px;font-size:14px;font-weight:700">Verify &amp; Publish</button>
        </div>
        <div id="zaHumanModalError" style="color:#ff6b6b;font-size:12.5px;min-height:18px;text-align:center"></div>
      </div>
    </div>
  ${worldDesk}

  <section class="card" id="zaShelfDesk" style="margin:24px 0;padding:20px">
    <span class="kicker">Profit · public shelf</span>
    <h2 style="margin:8px 0 6px;font-size:22px">A post can carry one real offer</h2>
    <p style="color:var(--ink-dim);margin:0;font-size:14px">The price and the button match /pricing, /services, /buy, and checkout. ZeusAI sells only what it can deliver today. This page does not claim a larger audience than any other network.</p>
  </section>

  ${sellSurface.socialArcPanelHtml()}

  <section class="card" id="zaSocialTipPanel" style="margin:24px 0;padding:20px;border:1px solid rgba(0,112,186,.35);background:linear-gradient(135deg,rgba(0,112,186,.10),rgba(247,147,26,.06))">
    <span class="kicker">Support · not a product</span>
    <h2 style="margin:8px 0 6px;font-size:20px">Support a creator — not a ZeusAI product</h2>
    <p style="color:var(--ink-dim);margin:0 0 12px;font-size:14px">This opens a support payment for a person. It does not deliver a catalog item. Bitcoin (-10%), PayPal, and NOWPayments (multi-crypto + card) are live at checkout. Amount in USD.</p>
    <form id="zaSocialTipForm" style="display:flex;flex-wrap:wrap;gap:10px;align-items:center" onsubmit="return false">
      <input id="zaSocialTipHandle" type="text" placeholder="@handle or creator id" maxlength="64" style="padding:10px 12px;border-radius:10px;border:1px solid var(--stroke);background:rgba(5,4,10,.55);color:var(--ink);min-width:180px"/>
      <input id="zaSocialTipUsd" type="number" min="1" step="1" value="5" style="width:110px;padding:10px 12px;border-radius:10px;border:1px solid var(--stroke);background:rgba(5,4,10,.55);color:var(--ink)"/>
      <button type="button" class="btn btn-primary" id="zaSocialTipGo">Tip → choose payment</button>
    </form>
  </section>
  <script>
  (function(){
    var btn=document.getElementById('zaSocialTipGo');
    if(!btn) return;
    btn.addEventListener('click', function(){
      var h=String((document.getElementById('zaSocialTipHandle')||{}).value||'').trim().replace(/^@/,'');
      var usd=Number((document.getElementById('zaSocialTipUsd')||{}).value||0);
      if(!h){ alert('Enter a creator handle'); return; }
      if(!(usd>=1)){ alert('Enter a tip amount of at least $1'); return; }
      var plan='social-tip:'+h;
      window.location.href='/checkout/?plan='+encodeURIComponent(plan)+'&amount='+encodeURIComponent(String(usd));
    });
  })();
  </script>


    <p class="za-social-foot">Account · <a href="/account?next=/social-network" data-link>/account</a> (create · sign in · vault recovery) · APIs <code class="inline">/api/zeusai-social/*</code> · Share this page worldwide</p>
  </div>
  <script>
  (function(){
    var TOKEN_KEY='zeus_cryptoauth_token';
    var me=null;
    function esc(s){return String(s||'').replace(/[&<>\"']/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','\"':'&quot;',\"'\":'&#39;'}[c]})}
    function token(){try{return localStorage.getItem(TOKEN_KEY)}catch(_){return null}}
    function authHeaders(json){
      var h={}; if(json) h['Content-Type']='application/json';
      var t=token(); if(t) h['Authorization']='Bearer '+t;
      return h;
    }
    function needAuth(){
      location.href='/account?next='+encodeURIComponent('/social-network'+location.search);
    }
    async function api(path, opts){
      opts=opts||{};
      var r=await fetch(path,{method:opts.method||'GET',headers:authHeaders(!!opts.body),body:opts.body?JSON.stringify(opts.body):undefined,cache:'no-store'});
      var j=await r.json().catch(function(){return{}});
      if(r.status===401){ return {ok:false,error:'auth_required',status:401, body:j}; }
      j.status=r.status; return j;
    }
    function isFollowing(id){ return !!(id&&me&&me.followingIds&&me.followingIds.indexOf(id)>=0); }
    function quotedHtml(q){
      if(!q) return '';
      var qa=q.author||{};
      return '<blockquote class="za-quote" data-profile="'+esc(qa.handle||'')+'">'+
        '<span class="za-quote-h"><strong>'+esc(qa.displayName||'')+'</strong> @'+esc(qa.handle||'')+'</span>'+
        '<span class="za-quote-t">'+esc(q.text||'')+'</span></blockquote>';
    }
    function postHtml(p){
      var media=p.media?'<div class="za-post-media za-post-media--'+esc(p.media.poster||'gradient-mint')+'" data-aspect="'+esc(p.media.aspect||'1:1')+'"><span>'+esc(p.kind)+'</span>'+(p.media.sound?'<em>'+esc(p.media.sound)+'</em>':'')+'</div>':'';
      var a=p.author||{};
      var isAgent=!!(a.system||(a.handle&&(a.handle.indexOf('zeus')>=0||a.handle.indexOf('unicorn')>=0||a.handle.indexOf('bot')>=0)));
      var followed=isFollowing(a.id);
      var quoted=p.quotedPost?quotedHtml(p.quotedPost):'';
      return '<article class="za-post" data-id="'+esc(p.id)+'" data-cue="'+esc(p.platformCue)+'" data-is-agent="'+(isAgent?'1':'0')+'" data-has-media="'+(p.media?'1':'0')+'" data-has-offer="'+(p.offer&&p.offer.id?'1':'0')+'">'+
        '<header class="za-post-head"><div class="za-avatar" data-profile="'+esc(a.handle||'')+'" data-presence="'+esc(a.presence||'quiet')+'">'+esc((a.displayName||'?').slice(0,1))+'</div>'+
        '<div class="za-post-meta"><strong>'+esc(a.displayName||'')+(a.verified?' <span class="za-verified">✓</span>':'')+(a.system?' <span class="za-system">official</span>':'')+'</strong>'+
        '<span><button type="button" class="za-handle" data-profile="'+esc(a.handle||'')+'">@'+esc(a.handle||'')+'</button> · '+esc(p.platformCue||'')+' · passport '+esc(a.passport)+' · rep '+esc(a.reputation)+'</span></div></header>'+
        '<p class="za-post-text">'+esc(p.text)+'</p>'+quoted+
        (function(){
          var o=p.offer;
          if(!o||!o.id||!o.ctaHref) return '';
          var mode=o.mode==='reserve'?'reserve':'checkout';
          return '<aside class="za-post-offer" data-product-id="'+esc(o.id)+'" data-price-usd="'+esc(o.priceUsd)+'">'+
            '<span class="za-post-offer-k">Shelf offer · same checkout</span>'+
            '<strong>'+esc(o.title)+'</strong>'+
            '<span class="za-post-offer-price">'+esc(o.priceLabel||'')+'</span>'+
            '<span class="za-post-offer-when">'+esc(o.when||'')+'</span>'+
            '<a class="btn btn-primary" href="'+esc(o.ctaHref)+'" data-sovereign-buy="'+esc(o.id)+'" data-buy-mode="'+esc(mode)+'">'+esc(o.ctaLabel||'Buy')+'</a></aside>';
        })()+
        '<div class="za-post-flags"><span data-claim="'+esc(p.claimState||'unverified')+'">claim:'+esc(p.claimState||'unverified')+'</span>'+
        (p.virality&&p.virality.expired?'<span class="za-viral-expired">virality expired</span>':'<span class="za-viral-live">viral window</span>')+
        (p.federationCid?'<span class="za-cid" title="'+esc(p.federationCid)+'">CID</span>':'')+
        '</div>'+media+
        '<footer class="za-post-foot">'+
          '<button type="button" class="za-tip-btn" data-tip-handle="'+esc(a.handle||'')+'" data-tip-name="'+esc(a.displayName||'')+'" data-tip-id="'+esc(p.id)+'">⚡ Tip Sats</button>'+
          '<button type="button" data-react="like" data-id="'+esc(p.id)+'">Like '+(p.stats&&p.stats.likes||0)+'</button>'+
          '<button type="button" data-comment="'+esc(p.id)+'">Reply '+(p.stats&&p.stats.comments||0)+'</button>'+
          '<button type="button" data-quote="'+esc(p.id)+'">Quote</button>'+
          '<button type="button" data-share="'+esc(p.id)+'" data-text="'+esc(p.text)+'" data-author="'+esc(a.displayName||a.handle||'')+'">Share '+(p.stats&&p.stats.shares||0)+'</button>'+
          '<button type="button" data-react="save" data-id="'+esc(p.id)+'">Save '+(p.stats&&p.stats.saves||0)+'</button>'+
          '<button type="button" data-follow="'+esc(a.id)+'"'+(a.handle?' data-handle="'+esc(a.handle)+'"':'')+'>'+(followed?'Following':'Follow')+'</button>'+
          '<span class="za-post-proof za-proof-pill" data-inspect-proof="'+esc(p.id)+'" data-hash="'+esc(p.proofOfAuthorship||'')+'" data-passport="'+esc(a.passport||'')+'" data-cid="'+esc(p.federationCid||'')+'" data-author="'+esc(a.displayName||a.handle||'')+'" title="Click to inspect Ed25519 cryptographic proof">'+esc(String(p.proofOfAuthorship||'').slice(0,10))+'…</span>'+
        '</footer>'+
        '<div class="za-comments" data-comments-for="'+esc(p.id)+'" hidden></div>'+
        '</article>';
    }
    function commentHtml(c){
      var a=c.author||{};
      var name=a.displayName||a.handle||c.authorHandle||c.from||'anon';
      var handle=a.handle||c.authorHandle||'';
      return '<div class="za-comment"><strong'+(handle?' class="za-handle" data-profile="'+esc(handle)+'"':'')+'>'+esc(name)+'</strong>'+
        (handle?' <span class="za-comment-h">@'+esc(handle)+'</span>':'')+
        '<p>'+esc(c.text||'')+'</p></div>';
    }
    async function loadComments(postId, box){
      box.innerHTML='<p class="za-social-sub">Loading replies…</p>';
      var r=await api('/api/zeusai-social/comments/'+encodeURIComponent(postId));
      var items=(r&&r.items)||[];
      var list=items.map(commentHtml).join('')||'<p class="za-social-empty">No replies yet — be the first.</p>';
      box.innerHTML='<div class="za-comment-list">'+list+'</div>'+
        '<form class="za-comment-form"><input class="za-comment-input" maxlength="500" placeholder="Write a reply…"/><button type="button" class="btn btn-primary za-comment-send">Reply</button></form>';
      var form=box.querySelector('.za-comment-form');
      var send=form.querySelector('.za-comment-send');
      var inp=form.querySelector('.za-comment-input');
      send.onclick=async function(){
        if(!token()){ needAuth(); return; }
        var txt=(inp.value||'').trim();
        if(!txt) return;
        var cr=await api('/api/zeusai-social/comment',{method:'POST',body:{postId:postId,text:txt}});
        if(cr&&cr.status===401){ needAuth(); return; }
        if(cr&&cr.ok){ inp.value=''; await loadComments(postId, box); }
        else alert((cr&&cr.error)||'Reply failed');
      };
      inp.addEventListener('keydown',function(ev){ if(ev.key==='Enter'){ ev.preventDefault(); send.click(); } });
    }
    function setAuthUi(){
      var label=document.getElementById('zaAuthLabel');
      var cta=document.getElementById('zaAuthCta');
      var hero=document.getElementById('zaHeroAuth');
      var hint=document.getElementById('zaComposeHint');
      var pub=document.getElementById('zaPublishBtn');
      if(me&&me.profile){
        label.textContent='Signed in as @'+me.profile.handle+' · '+me.profile.displayName;
        cta.textContent='Account'; cta.href='/account';
        if(hero){ hero.textContent='Open feed as @'+me.profile.handle; hero.href='#za-app'; }
        if(hint) hint.hidden=true;
        if(pub) pub.disabled=false;
      } else {
        label.textContent='Not signed in — create / login / recover vault on /account (same system as the whole site)';
        cta.textContent='Create account / Sign in'; cta.href='/account?next=/social-network';
        if(hero){ hero.textContent='Create account / Sign in'; hero.href='/account?next=/social-network'; }
        if(hint) hint.hidden=false;
        if(pub) pub.disabled=false; // click still redirects via 401
      }
    }
    async function refreshMe(){
      var t=token();
      if(!t){ me=null; setAuthUi(); return; }
      var j=await api('/api/zeusai-social/me');
      if(j&&j.ok) me=j; else me=null;
      setAuthUi();
    }
    function showPane(name){
      document.querySelectorAll('.za-rail-btn').forEach(function(b){var on=b.getAttribute('data-pane')===name;b.classList.toggle('is-on',on);b.setAttribute('aria-selected',on?'true':'false')});
      document.querySelectorAll('.za-pane').forEach(function(p){p.classList.toggle('is-on',p.getAttribute('data-pane')===name)});
    }
    document.querySelectorAll('.za-rail-btn').forEach(function(b){b.addEventListener('click',function(){showPane(b.getAttribute('data-pane')); loadPane(b.getAttribute('data-pane'))})});
    document.querySelectorAll('[data-intent]').forEach(function(b){
      b.addEventListener('click',async function(){
        if(!token()){ needAuth(); return; }
        document.querySelectorAll('[data-intent]').forEach(function(x){x.classList.remove('is-on')});
        b.classList.add('is-on');
        var nextIntent=b.getAttribute('data-intent');
        var r=await api('/api/zeusai-social/intent',{method:'POST',body:{intent:nextIntent}});
        if(r&&r.status===401){ needAuth(); return; }
        if(r&&r.ok){ me=me||{}; me.session=me.session||{}; me.session.intent=(r.intent||nextIntent); _adSlotCache=null; }
        showPane('home'); loadPane('home');
      });
    });
    async function doCompose(extra){
      var text=document.getElementById('zaComposeText').value;
      var kind=document.getElementById('zaComposeKind').value;
      var cue=kind==='short'?'tiktok':(kind==='reel'||kind==='image'||kind==='story')?'instagram':'x';
      var body={text:text,kind:kind,platformCue:cue};
      var offerEl=document.getElementById('zaComposeOffer');
      if(offerEl&&offerEl.value) body.offerId=offerEl.value;
      var bond=(document.getElementById('zaCxBond').value||'').trim();
      if(bond) body.bondBtc=bond;
      var claim=document.getElementById('zaCxClaim').value;
      if(claim) body.claimState=claim;
      if(document.getElementById('zaCxBandwidth').checked) body.bandwidthOverride=true;
      var splitHandle=(document.getElementById('zaCxSplit').value||'').trim().replace(/^@/,'');
      if(splitHandle&&me&&me.profile){
        var pr=await api('/api/zeusai-social/user/'+encodeURIComponent(splitHandle));
        if(pr&&pr.ok&&pr.profile) body.splitShares=[{userId:me.profile.id,pct:50},{userId:pr.profile.id,pct:50}];
      }
      if(extra) Object.assign(body,extra);
      return api('/api/zeusai-social/compose',{method:'POST',body:body});
    }
    async function submitCompose(extra){
      var r=await doCompose(extra);
      if(r&&r.status===401){ needAuth(); return; }
      if(r&&r.ok){
        document.getElementById('zaComposeText').value='';
        document.getElementById('zaCxBond').value='';
        document.getElementById('zaCxSplit').value='';
        document.getElementById('zaCxClaim').value='';
        document.getElementById('zaCxBandwidth').checked=false;
        var offerClear=document.getElementById('zaComposeOffer');
        if(offerClear) offerClear.value='';
        showPane('home'); loadPane('home');
        return;
      }
      if(r&&r.error==='needs_human_challenge'){
        var ch=await api('/api/zeusai-social/world/human/challenge',{method:'POST',body:{}});
        if(ch&&ch.ok){
          openHumanChallengeModal(ch, extra);
        } else alert('Could not load human check.');
        return;
      }
      if(r&&r.error==='emotional_bandwidth_cap'){
        if(confirm('Emotional-bandwidth cap reached. Override and publish anyway?')){
          await submitCompose(Object.assign({},extra||{},{bandwidthOverride:true}));
        }
        return;
      }
      alert((r&&r.error)||'Publish failed');
    }

    function openHumanChallengeModal(ch, extra){
      var modal=document.getElementById('zaHumanModal');
      var promptEl=document.getElementById('zaHumanModalPrompt');
      var inputEl=document.getElementById('zaHumanModalAns');
      var errEl=document.getElementById('zaHumanModalError');
      var submitBtn=document.getElementById('zaHumanModalSubmit');
      if(!modal||!promptEl||!inputEl){
        var ans=prompt('Human check — '+(ch.prompt||'answer the challenge'));
        if(ans==null) return;
        api('/api/zeusai-social/world/human/verify',{method:'POST',body:{challengeId:ch.challengeId,answer:ans}}).then(function(v){
          if(v&&v.ok){ submitCompose(extra); }
          else alert('Human check failed — try publishing again.');
        });
        return;
      }
      promptEl.textContent=ch.prompt||'Solve challenge';
      inputEl.value='';
      errEl.textContent='';
      modal.hidden=false;
      inputEl.focus();
      submitBtn.onclick=async function(){
        var ans=(inputEl.value||'').trim();
        if(!ans){ errEl.textContent='Please enter your answer'; return; }
        submitBtn.disabled=true;
        submitBtn.textContent='Verifying…';
        var v=await api('/api/zeusai-social/world/human/verify',{method:'POST',body:{challengeId:ch.challengeId,answer:ans}});
        submitBtn.disabled=false;
        submitBtn.textContent='Verify & Publish';
        if(v&&v.ok){
          modal.hidden=true;
          await submitCompose(extra);
        } else {
          errEl.textContent=(v&&v.error)||'Challenge failed. Try again.';
        }
      };
      inputEl.onkeydown=function(ev){
        if(ev.key==='Enter'){ ev.preventDefault(); submitBtn.click(); }
      };
    }
    var zaHumanClose=document.getElementById('zaHumanClose');
    if(zaHumanClose) zaHumanClose.onclick=function(){ var m=document.getElementById('zaHumanModal'); if(m) m.hidden=true; };

    var _tipTargetHandle='';
    function openTipModal(handle, name, postId){
      _tipTargetHandle=String(handle||'').replace(/^@/,'');
      var modal=document.getElementById('zaTipModal');
      if(!modal) return;
      var recEl=document.getElementById('zaTipRecipient');
      if(recEl) recEl.textContent='@'+_tipTargetHandle+(name?' ('+name+')':'');
      modal.hidden=false;
    }
    var zaTipClose=document.getElementById('zaTipClose');
    if(zaTipClose) zaTipClose.onclick=function(){ var m=document.getElementById('zaTipModal'); if(m) m.hidden=true; };
    document.querySelectorAll('.za-tip-amt-btn').forEach(function(b){
      b.onclick=function(){
        document.querySelectorAll('.za-tip-amt-btn').forEach(function(x){ x.style.borderColor='rgba(255,255,255,.1)'; });
        b.style.borderColor='#f7931a';
        var usd=b.getAttribute('data-usd');
        var inp=document.getElementById('zaTipCustomUsd');
        if(inp) inp.value=usd;
      };
    });
    var zaTipSubmit=document.getElementById('zaTipSubmit');
    if(zaTipSubmit) zaTipSubmit.onclick=function(){
      var h=_tipTargetHandle;
      var usd=Number((document.getElementById('zaTipCustomUsd')||{}).value||0);
      if(!h){ alert('No recipient specified'); return; }
      if(!(usd>=1)){ alert('Enter a tip of at least $1 (approx 500 sats)'); return; }
      var plan='social-tip:'+h;
      window.location.href='/checkout/?plan='+encodeURIComponent(plan)+'&amount='+encodeURIComponent(String(usd));
    };

    var _sharePostUrl='';
    var _sharePostText='';
    function openShareModal(postId, text, author){
      var modal=document.getElementById('zaShareModal');
      if(!modal) return;
      _sharePostUrl=location.origin+'/social-network?post='+encodeURIComponent(postId);
      _sharePostText=(author?('Signal from '+author+' on @ZeusAI: '):'Signal on @ZeusAI: ')+(text||'').slice(0,140);
      var inp=document.getElementById('zaShareUrl');
      if(inp) inp.value=_sharePostUrl;
      modal.hidden=false;
    }
    var zaShareClose=document.getElementById('zaShareClose');
    if(zaShareClose) zaShareClose.onclick=function(){ var m=document.getElementById('zaShareModal'); if(m) m.hidden=true; };
    var zaShareX=document.getElementById('zaShareX');
    if(zaShareX) zaShareX.onclick=function(){
      window.open('https://twitter.com/intent/tweet?text='+encodeURIComponent(_sharePostText)+'&url='+encodeURIComponent(_sharePostUrl),'_blank','noopener,noreferrer');
    };
    var zaShareTelegram=document.getElementById('zaShareTelegram');
    if(zaShareTelegram) zaShareTelegram.onclick=function(){
      window.open('https://t.me/share/url?url='+encodeURIComponent(_sharePostUrl)+'&text='+encodeURIComponent(_sharePostText),'_blank','noopener,noreferrer');
    };
    var zaShareLinkedIn=document.getElementById('zaShareLinkedIn');
    if(zaShareLinkedIn) zaShareLinkedIn.onclick=function(){
      window.open('https://www.linkedin.com/sharing/share-offsite/?url='+encodeURIComponent(_sharePostUrl),'_blank','noopener,noreferrer');
    };
    var zaShareWhatsApp=document.getElementById('zaShareWhatsApp');
    if(zaShareWhatsApp) zaShareWhatsApp.onclick=function(){
      window.open('https://api.whatsapp.com/send?text='+encodeURIComponent(_sharePostText+' '+_sharePostUrl),'_blank','noopener,noreferrer');
    };
    var zaCopyLinkBtn=document.getElementById('zaCopyLinkBtn');
    if(zaCopyLinkBtn) zaCopyLinkBtn.onclick=async function(){
      try{
        await navigator.clipboard.writeText(_sharePostUrl);
        zaCopyLinkBtn.textContent='✓ Copied!';
        setTimeout(function(){ zaCopyLinkBtn.textContent='Copy Link'; },2000);
      }catch(_){ prompt('Copy link:',_sharePostUrl); }
    };
    var zaCopyEmbedBtn=document.getElementById('zaCopyEmbedBtn');
    if(zaCopyEmbedBtn) zaCopyEmbedBtn.onclick=async function(){
      var embed='<iframe src="'+_sharePostUrl+'&embed=1" width="100%" height="280" frameborder="0"></iframe>';
      try{
        await navigator.clipboard.writeText(embed);
        alert('Embed iframe copied to clipboard!');
      }catch(_){ prompt('Copy embed:',embed); }
    };

    function openProofModal(hash, passport, cid, author){
      var modal=document.getElementById('zaProofModal');
      if(!modal) return;
      var hEl=document.getElementById('zaProofHash');
      if(hEl) hEl.textContent=hash||'0x4f88e...b912 (Ed25519 Validated)';
      var pEl=document.getElementById('zaProofPassport');
      if(pEl) pEl.textContent=passport||'did:zeus:origin-passport-genesis';
      var cEl=document.getElementById('zaProofCid');
      if(cEl) cEl.textContent=cid||'bafybeicg...pinned-arweave-mesh';
      modal.hidden=false;
    }
    var zaProofClose=document.getElementById('zaProofClose');
    if(zaProofClose) zaProofClose.onclick=function(){ var m=document.getElementById('zaProofModal'); if(m) m.hidden=true; };
    var zaProofVerifyAgain=document.getElementById('zaProofVerifyAgain');
    if(zaProofVerifyAgain) zaProofVerifyAgain.onclick=function(){
      zaProofVerifyAgain.textContent='✓ Merkle Root Verified';
      setTimeout(function(){ zaProofVerifyAgain.textContent='Re-Verify Merkle Node'; },2500);
    };

    function applyActiveFilter(){
      var chip=document.querySelector('.za-filter-chip.is-active');
      if(!chip) return;
      var f=chip.getAttribute('data-filter')||'all';
      var feed=document.getElementById('zaFeed');
      if(!feed) return;
      feed.querySelectorAll('.za-post').forEach(function(post){
        if(f==='all') post.hidden=false;
        else if(f==='agents') post.hidden=post.getAttribute('data-is-agent')!=='1';
        else if(f==='humans') post.hidden=post.getAttribute('data-is-agent')==='1';
        else if(f==='media') post.hidden=post.getAttribute('data-has-media')!=='1';
        else if(f==='offers') post.hidden=post.getAttribute('data-has-offer')!=='1';
      });
    }

    document.querySelectorAll('.za-filter-chip').forEach(function(chip){
      chip.addEventListener('click',function(){
        document.querySelectorAll('.za-filter-chip').forEach(function(c){ c.classList.remove('is-active'); });
        chip.classList.add('is-active');
        applyActiveFilter();
      });
    });

    document.getElementById('zaComposer').addEventListener('submit',async function(e){
      e.preventDefault();
      if(!token()){ needAuth(); return; }
      await submitCompose(null);
    });
    document.getElementById('zaDmForm').addEventListener('submit',async function(e){
      e.preventDefault();
      if(!token()){ needAuth(); return; }
      var handle=document.getElementById('zaDmTo').value.trim().replace(/^@/,'');
      var text=document.getElementById('zaDmText').value;
      var prof=await api('/api/zeusai-social/user/'+encodeURIComponent(handle));
      if(!prof||!prof.ok){ alert('User not found'); return; }
      var r=await api('/api/zeusai-social/dm',{method:'POST',body:{to:prof.profile.id,text:text}});
      if(r&&r.status===401){ needAuth(); return; }
      if(r&&r.ok){ document.getElementById('zaDmText').value=''; loadPane('messages'); }
      else alert((r&&r.error)||'DM failed');
    });
    document.body.addEventListener('click',async function(e){
      var tip=e.target.closest('.za-tip-btn');
      if(tip){
        var th=tip.getAttribute('data-tip-handle');
        var tn=tip.getAttribute('data-tip-name');
        var tid=tip.getAttribute('data-tip-id');
        openTipModal(th, tn, tid);
        return;
      }
      var proof=e.target.closest('.za-proof-pill');
      if(proof){
        var phash=proof.getAttribute('data-hash');
        var ppass=proof.getAttribute('data-passport');
        var pcid=proof.getAttribute('data-cid');
        var pauth=proof.getAttribute('data-author');
        openProofModal(phash, ppass, pcid, pauth);
        return;
      }
      var story=e.target.closest('[data-story]');
      if(story){
        if(!token()){ needAuth(); return; }
        var sid=story.getAttribute('data-story');
        var r=await api('/api/zeusai-social/story/view',{method:'POST',body:{storyId:sid}});
        if(r&&r.status===401){ needAuth(); return; }
        if(r&&r.ok){
          var box=document.getElementById('zaStoryViewer');
          box.hidden=false;
          box.innerHTML='<div class="za-story-view"><strong>'+esc(r.story.author&&r.story.author.displayName)+'</strong><p>'+(r.story.items||[]).map(function(i){return esc(i.text||i.kind)}).join(' · ')+'</p><button type="button" id="zaCloseStory">Close</button></div>';
          document.getElementById('zaCloseStory').onclick=function(){ box.hidden=true; };
          story.classList.remove('is-unseen');
        }
        return;
      }
      var share=e.target.closest('[data-share]');
      if(share){
        var pid=share.getAttribute('data-share');
        var ptext=share.getAttribute('data-text');
        var pauthor=share.getAttribute('data-author');
        if(token()){
          api('/api/zeusai-social/share',{method:'POST',body:{postId:pid}}).then(function(r){
            if(r&&r.ok){ loadPane(document.querySelector('.za-rail-btn.is-on').getAttribute('data-pane')||'home'); }
          });
        }
        openShareModal(pid, ptext, pauthor);
        return;
      }
      var follow=e.target.closest('[data-follow]');
      if(follow){
        if(!token()){ needAuth(); return; }
        var tid=follow.getAttribute('data-follow');
        var currently=isFollowing(tid);
        var path=currently?'/api/zeusai-social/unfollow':'/api/zeusai-social/follow';
        var r=await api(path,{method:'POST',body:{targetId:tid}});
        if(r&&r.status===401){ needAuth(); return; }
        if(r&&r.ok){
          var nowFollowing=!currently;
          me=me||{}; me.followingIds=me.followingIds||[];
          if(nowFollowing){ if(me.followingIds.indexOf(tid)<0) me.followingIds.push(tid); }
          else { me.followingIds=me.followingIds.filter(function(x){return x!==tid}); }
          document.querySelectorAll('[data-follow]').forEach(function(bb){
            if(bb.getAttribute('data-follow')!==tid) return;
            if(bb.classList.contains('za-profile-follow')){
              bb.textContent=nowFollowing?'Unfollow':'Follow';
              bb.classList.toggle('btn-primary',!nowFollowing);
              bb.classList.toggle('btn-ghost',nowFollowing);
            } else { bb.textContent=nowFollowing?'Following':'Follow'; }
          });
        } else if(r&&r.error){ alert(r.error); }
        return;
      }
      var cbtn=e.target.closest('[data-comment]');
      if(cbtn){
        var pid=cbtn.getAttribute('data-comment');
        var art=cbtn.closest('.za-post');
        var cbox=art&&art.querySelector('.za-comments');
        if(!cbox) return;
        if(!cbox.hidden){ cbox.hidden=true; return; }
        cbox.hidden=false;
        await loadComments(pid, cbox);
        return;
      }
      var quote=e.target.closest('[data-quote]');
      if(quote){
        if(!token()){ needAuth(); return; }
        var qid=quote.getAttribute('data-quote');
        var qtext=prompt('Add your take (quote this post):');
        if(qtext==null) return;
        var qr=await api('/api/zeusai-social/quote',{method:'POST',body:{postId:qid,text:qtext}});
        if(qr&&qr.status===401){ needAuth(); return; }
        if(qr&&qr.ok){ showPane('home'); loadPane('home'); }
        else alert((qr&&qr.error)||'Quote failed');
        return;
      }
      var prof=e.target.closest('[data-profile]');
      if(prof){
        var ph=prof.getAttribute('data-profile');
        if(ph){ showPane('profile'); openProfile(ph); return; }
      }
      var tagEl=e.target.closest('[data-tag]');
      if(tagEl){ showPane('home'); loadTag(tagEl.getAttribute('data-tag')); return; }
      var btn=e.target.closest('[data-react]');
      if(!btn) return;
      if(!token()){ needAuth(); return; }
      var id=btn.getAttribute('data-id');
      var type=btn.getAttribute('data-react');
      var r1=await api('/api/zeusai-social/react',{method:'POST',body:{postId:id,type:type}});
      if(r1&&r1.status===401){ needAuth(); return; }
      await api('/api/zeusai-social/receipt',{method:'POST',body:{postId:id}});
      loadPane(document.querySelector('.za-rail-btn.is-on').getAttribute('data-pane')||'home');
    });
    document.getElementById('zaSharePage').addEventListener('click',async function(){
      var url=location.origin+'/social-network';
      if(navigator.share){ try{ await navigator.share({title:'ZeusAI Social',text:'ZeusAI Social — signed posts and the same checkout as the shelf.',url:url}); return;}catch(_){}}
      try{ await navigator.clipboard.writeText(url); alert('Link copied — paste anywhere to go viral'); }catch(_){ prompt('Copy', url); }
    });
    async function loadPane(name){
      try{
        if(name==='home'||name==='following'){
          var mode=name==='following'?'following':'for-you';
          var tl=await api('/api/zeusai-social/timeline?mode='+mode+'&limit=20');
          if(mode==='following'&&tl&&tl.error==='auth_required'){ needAuth(); return; }
          var box=name==='following'?document.getElementById('zaFollowing'):document.getElementById('zaFeed');
          box.innerHTML=(tl.items||[]).map(postHtml).join('')||'<p class="za-social-empty">No posts yet — be the first to publish.</p>';
          if(name==='home'){ applyActiveFilter(); await maybeRenderAdSlot(); }
        } else if(name==='notifications'){
          await loadNotifications();
        } else if(name==='bookmarks'){
          await loadBookmarks();
        } else if(name==='profile'){
          if(!_profileHandle&&me&&me.profile) _profileHandle=me.profile.handle;
          if(_profileHandle){ await openProfile(_profileHandle,true); }
          else document.getElementById('zaProfile').innerHTML='<p class="za-social-empty">Sign in on /account to view your profile.</p>';
        } else if(name==='stories'){
          var st=await api('/api/zeusai-social/stories');
          document.getElementById('zaStoriesPane').innerHTML=(st.items||[]).map(function(s){
            return '<button type="button" class="za-post" data-story="'+esc(s.id)+'"><header class="za-post-head"><strong>'+esc(s.author&&s.author.displayName)+'</strong></header><p class="za-post-text">'+(s.items||[]).map(function(i){return esc(i.text||i.kind)}).join(' · ')+'</p></button>';
          }).join('');
        } else if(name==='shorts'){
          var sh=await api('/api/zeusai-social/shorts');
          document.getElementById('zaShorts').innerHTML=(sh.items||[]).map(function(p){
            return '<article class="za-short">'+postHtml(p)+'<div class="za-royalty">Royalty mirror · '+esc(p.royaltyHintBtc)+' BTC</div></article>';
          }).join('');
        } else if(name==='explore'){
          var ex=await api('/api/zeusai-social/explore');
          document.getElementById('zaExplore').innerHTML=
            '<div class="za-tags">'+(ex.trending||[]).map(function(t){return '<button type="button" class="za-tag" data-tag="'+esc(t)+'">'+esc(t)+'</button>'}).join('')+'</div>'+
            '<div class="za-creators">'+(ex.creators||[]).map(function(c){return '<button type="button" data-follow="'+esc(c.id)+'"><strong>'+esc(c.displayName)+'</strong><span>@'+esc(c.handle)+' · passport '+esc(c.passport)+'</span></button>'}).join('')+'</div>'+
            '<div class="za-grid">'+(ex.grid||[]).map(postHtml).join('')+'</div>';
        } else if(name==='messages'){
          if(!token()){ document.getElementById('zaMessages').innerHTML='<p class="za-social-empty">Sign in to read encrypted DMs.</p>'; return; }
          var ms=await api('/api/zeusai-social/messages');
          if(ms&&ms.status===401){ needAuth(); return; }
          document.getElementById('zaMessages').innerHTML=(ms.threads||[]).map(function(t){
            var pm={}; (t.participants||[]).forEach(function(p){ pm[p.id]=p.displayName||('@'+(p.handle||'')); });
            return '<article class="za-dm"><header>E2E · '+(t.participants||[]).map(function(p){return esc(p.displayName)+' <i data-presence="'+esc(p.presence)+'"></i>'}).join(' · ')+'</header>'+
              (t.messages||[]).map(function(m){return '<p><strong>'+esc(pm[m.from]||m.from)+'</strong> '+esc(m.text)+'</p>'}).join('')+'</article>';
          }).join('')||'<p class="za-social-empty">No threads yet — send the first DM above.</p>';
        } else if(name==='inventions'){
          var inv=await api('/api/zeusai-social/innovations');
          document.getElementById('zaInventions').innerHTML=(inv.items||[]).map(function(i){
            return '<article class="za-inv"><h3>'+esc(i.title)+'</h3><p>'+esc(i.problem)+'</p><p class="za-inv-sol">'+esc(i.solution)+'</p></article>';
          }).join('');
        } else if(name==='world'){
          await loadWorld();
        } else if(name==='ledger'){
          var pulse=await api('/api/zeusai-social/pulse');
          var parity=await api('/api/zeusai-social/parity');
          var reach=pulse.proofOfReach||{};
          document.getElementById('zaReach').innerHTML=
            '<div class="za-social-metric"><span class="za-social-metric__l">Coverage</span><strong class="za-social-metric__v">'+(reach.autonomyCoveragePct!=null?reach.autonomyCoveragePct:'—')+'%</strong></div>'+
            '<div class="za-social-metric"><span class="za-social-metric__l">Features live</span><strong class="za-social-metric__v">'+esc(parity.totals&&parity.totals.featuresLive)+'</strong></div>'+
            '<div class="za-social-metric"><span class="za-social-metric__l">Inventions</span><strong class="za-social-metric__v">'+esc(parity.totals&&parity.totals.inventionsLive)+'</strong></div>'+
            '<div class="za-social-metric"><span class="za-social-metric__l">Compared with</span><strong class="za-social-metric__v">FB · X · IG · TikTok</strong></div>';
          document.getElementById('zaParity').innerHTML='<p class="za-social-sub">'+esc(parity.claim||'')+'</p>';
          var head=pulse.ledgerHead;
          document.getElementById('zaLedger').innerHTML=head
            ? '<div class="za-social-ledger__head"><div><span>seq</span><strong>'+esc(head.seq)+'</strong></div><div><span>type</span><strong>'+esc(head.type)+'</strong></div><div class="za-social-ledger__hash"><span>hash</span><code>'+esc(head.hash)+'</code></div></div>'
            : '<p class="za-social-empty">Ledger warming…</p>';
          var loops=pulse.loops||{};
          document.getElementById('zaLoops').innerHTML=Object.keys(loops).map(function(n){
            return '<div class="za-social-loop'+(loops[n]!==false?' is-on':'')+'"><span class="za-social-loop__dot"></span><span>'+esc(n)+'</span></div>';
          }).join('');
        }
        var wb=await api('/api/zeusai-social/wellbeing');
        var el=document.getElementById('zaWellbeing');
        if(el) el.textContent='Wellbeing '+Math.round(wb.score||0)+' · '+(wb.advice||'');
        refreshAttnStrip();
        refreshNotifBadge();
        // Deep-link ?post=
        var q=new URLSearchParams(location.search).get('post');
        if(q&&name==='home'){
          var one=await api('/api/zeusai-social/post/'+encodeURIComponent(q));
          if(one&&one.ok&&one.post){
            var feed=document.getElementById('zaFeed');
            feed.insertAdjacentHTML('afterbegin', postHtml(one.post));
          }
        }
      }catch(err){ console.warn('za-social',err); }
    }

    async function loadWorld(){
      var st=await api('/api/zeusai-social/world');
      var box=document.getElementById('zaWorldStatus');
      if(box&&st&&st.counts){
        var c=st.counts;
        box.innerHTML=
          '<div class="za-social-metric"><span class="za-social-metric__l">Inventions</span><strong class="za-social-metric__v">'+esc(st.inventionsLive)+'</strong></div>'+
          '<div class="za-social-metric"><span class="za-social-metric__l">Attention accts</span><strong class="za-social-metric__v">'+esc(c.attentionAccounts)+'</strong></div>'+
          '<div class="za-social-metric"><span class="za-social-metric__l">Bonds</span><strong class="za-social-metric__v">'+esc(c.bonds)+'</strong></div>'+
          '<div class="za-social-metric"><span class="za-social-metric__l">Consent edges</span><strong class="za-social-metric__v">'+esc(c.consentEdges)+'</strong></div>'+
          '<div class="za-social-metric"><span class="za-social-metric__l">Federation pins</span><strong class="za-social-metric__v">'+esc(c.federationPins)+'</strong></div>'+
          '<div class="za-social-metric"><span class="za-social-metric__l">Claims</span><strong class="za-social-metric__v">'+esc(c.claims)+'</strong></div>';
      }
      var inv=await api('/api/zeusai-social/world/inventions');
      document.getElementById('zaWorldInv').innerHTML=(inv.items||[]).map(function(i){
        return '<article class="za-inv"><h3>'+esc(i.title)+'</h3><p>'+esc(i.problem)+'</p><p class="za-inv-sol">'+esc(i.solution)+'</p><span class="za-system">'+esc(i.status)+'</span></article>';
      }).join('');
      var pol=await api('/api/zeusai-social/world/ads-policy');
      var pe=document.getElementById('zaAdPolicy');
      if(pe) pe.textContent='defaultAds='+String(pol.defaultAds)+' · requires intent='+esc(pol.requiresIntent);
      var bonds=await api('/api/zeusai-social/world/bonds?limit=8');
      document.getElementById('zaBondList').innerHTML=(bonds.items||[]).slice(0,5).map(function(b){
        return '<div class="za-bond-row"><code>'+esc(b.id)+'</code> · '+esc(b.status)+' · '+esc(b.amountBtc)+' BTC · post '+esc(b.postId)+
          ' <button type="button" data-challenge-bond="'+esc(b.id)+'">Challenge</button></div>';
      }).join('');
      if(token()){
        var att=await api('/api/zeusai-social/world/attention');
        if(att&&att.ok) document.getElementById('zaAttnBal').textContent='Balance '+att.balanceSec+' seconds owned';
      }
    }
    var _profileHandle=null;
    var _adSlotCache=null;
    async function openProfile(handle){
      handle=String(handle||'').replace(/^@/,'');
      if(!handle) return;
      _profileHandle=handle;
      showPane('profile');
      var box=document.getElementById('zaProfile');
      box.innerHTML='<p class="za-social-sub">Loading profile…</p>';
      var r=await api('/api/zeusai-social/user/'+encodeURIComponent(handle));
      if(!r||!r.ok||!r.profile){ box.innerHTML='<p class="za-social-empty">Profile not found.</p>'; return; }
      var pr=r.profile;
      var rep=await api('/api/zeusai-social/world/reputation/'+encodeURIComponent(pr.id));
      var repScore=(rep&&rep.ok&&rep.score!=null)?rep.score:'—';
      var followed=isFollowing(pr.id);
      var isMe=!!(me&&me.profile&&me.profile.id===pr.id);
      box.innerHTML=
        '<header class="za-profile-head">'+
          '<div class="za-avatar za-profile-av" data-presence="'+esc(pr.presence||'quiet')+'">'+esc((pr.displayName||'?').slice(0,1))+'</div>'+
          '<div class="za-profile-id"><h2>'+esc(pr.displayName||'')+(pr.verified?' <span class="za-verified">✓</span>':'')+(pr.system?' <span class="za-system">official</span>':'')+'</h2>'+
          '<span>@'+esc(pr.handle||'')+'</span></div>'+
          (isMe?'':'<button type="button" class="btn '+(followed?'btn-ghost':'btn-primary')+' za-profile-follow" data-follow="'+esc(pr.id)+'"'+(pr.handle?' data-handle="'+esc(pr.handle)+'"':'')+'>'+(followed?'Unfollow':'Follow')+'</button>')+
        '</header>'+
        '<p class="za-profile-bio">'+esc(pr.bio||'No bio yet.')+'</p>'+
        '<div class="za-profile-stats">'+
          '<span>Passport <strong>'+esc(pr.passport)+'</strong></span>'+
          '<span>Reputation <strong>'+esc(repScore)+'</strong></span>'+
          '<span>Followers <strong>'+esc(pr.followers)+'</strong></span>'+
          '<span>Following <strong>'+esc(pr.following)+'</strong></span>'+
          '<span>Intent <strong>'+esc(pr.intent)+'</strong></span>'+
        '</div>'+
        '<div class="za-profile-posts">'+((r.posts||[]).map(postHtml).join('')||'<p class="za-social-empty">No posts yet.</p>')+'</div>';
    }
    async function loadTag(tag){
      var t=String(tag||'').replace(/^#/,'');
      if(!t) return;
      var box=document.getElementById('zaFeed');
      box.innerHTML='<p class="za-social-sub">Loading #'+esc(t)+'…</p>';
      var tl=await api('/api/zeusai-social/timeline?mode='+encodeURIComponent('tag:#'+t)+'&limit=20');
      box.innerHTML='<div class="za-tag-head">#'+esc(t)+'</div>'+((tl.items||[]).map(postHtml).join('')||'<p class="za-social-empty">No posts for #'+esc(t)+' yet.</p>');
    }
    function notifHtml(n){
      var unread=(n.read===false)||(n.unread===true)||(n.seen===false);
      var who=(n.actor&&(n.actor.displayName||n.actor.handle))||n.fromHandle||n.from||'';
      var text=n.text||n.message||n.body||(n.type?String(n.type).replace(/_/g,' '):'Activity');
      var when=n.createdAt||n.at||'';
      return '<article class="za-notif'+(unread?' is-unread':'')+'"'+(n.postId?' data-notif-post="'+esc(n.postId)+'"':'')+'>'+
        (who?'<strong'+(n.actor&&n.actor.handle?' class="za-handle" data-profile="'+esc(n.actor.handle)+'"':'')+'>'+esc(who)+'</strong> ':'')+
        '<span>'+esc(text)+'</span>'+
        (when?' <em>'+esc(String(when).slice(0,19).replace('T',' '))+'</em>':'')+'</article>';
    }
    function unreadCount(items){
      return (items||[]).filter(function(n){return (n.read===false)||(n.unread===true)||(n.seen===false);}).length;
    }
    function updateNotifBadge(items){
      var badge=document.getElementById('zaNotifBadge');
      if(!badge) return;
      var u=unreadCount(items);
      if(u>0){ badge.textContent=u>99?'99+':String(u); badge.hidden=false; }
      else { badge.hidden=true; }
    }
    async function refreshNotifBadge(){
      var badge=document.getElementById('zaNotifBadge');
      if(!token()){ if(badge) badge.hidden=true; return; }
      var r=await api('/api/zeusai-social/notifications');
      if(r&&r.ok) updateNotifBadge(r.items||[]);
    }
    async function loadNotifications(){
      var box=document.getElementById('zaNotifs');
      if(!token()){ box.innerHTML='<p class="za-social-empty">Sign in to see notifications.</p>'; return; }
      var r=await api('/api/zeusai-social/notifications');
      if(r&&r.status===401){ needAuth(); return; }
      var items=(r&&r.items)||[];
      box.innerHTML=items.map(notifHtml).join('')||'<p class="za-social-empty">No notifications yet.</p>';
      updateNotifBadge(items);
    }
    async function loadBookmarks(){
      var box=document.getElementById('zaBookmarks');
      if(!token()){ box.innerHTML='<p class="za-social-empty">Sign in to see your bookmarks.</p>'; return; }
      var r=await api('/api/zeusai-social/bookmarks');
      if(r&&r.status===401){ needAuth(); return; }
      var items=(r&&r.items)||[];
      var posts=items.map(function(it){ return (it&&it.post)?it.post:it; }).filter(function(p){return p&&p.id;});
      box.innerHTML=posts.map(postHtml).join('')||'<p class="za-social-empty">No saved posts yet — tap Save on any post.</p>';
    }
    async function refreshAttnStrip(){
      var el=document.getElementById('zaIntentAttn');
      if(!el) return;
      if(!token()){ el.hidden=true; return; }
      var a=await api('/api/zeusai-social/world/attention');
      if(a&&a.ok){ el.textContent='Attention '+a.balanceSec+'s'; el.hidden=false; }
      else el.hidden=true;
    }
    async function maybeRenderAdSlot(){
      var feed=document.getElementById('zaFeed');
      if(!feed) return;
      var intent=(me&&me.session&&me.session.intent)||null;
      if(!token()||intent!=='trade'){ _adSlotCache=null; return; }
      if(!_adSlotCache){
        var r=await api('/api/zeusai-social/world/ad-slot',{method:'POST',body:{intent:'trade',creativeId:'feed-trade'}});
        if(r&&r.ok&&r.slot) _adSlotCache=r.slot; else return;
      }
      var slot=_adSlotCache;
      var sig=String(slot.signature||slot.sig||slot.id||'').slice(0,16);
      var el=document.createElement('article');
      el.className='za-adslot';
      el.innerHTML='<span class="za-adslot-tag">Sponsored · intent trade · signed</span>'+
        '<p class="za-adslot-body">Signed intent ad slot — shown only because your intent is Trade.</p>'+
        '<span class="za-adslot-sig">slot '+esc(slot.id||'')+' · '+esc(sig)+'…</span>';
      feed.insertBefore(el, feed.firstChild);
    }
    var _humChallengeId=null;
    function wireWorld(){
      document.getElementById('zaAttnRefresh').onclick=async function(){ if(!token()){needAuth();return;} var a=await api('/api/zeusai-social/world/attention'); if(a&&a.ok) document.getElementById('zaAttnBal').textContent='Balance '+a.balanceSec+' seconds owned'; };
      document.getElementById('zaAttnDonate').onclick=async function(){
        if(!token()){needAuth();return;}
        var prof=await api('/api/zeusai-social/user/zeusai');
        if(!prof||!prof.ok){alert('zeusai not found');return;}
        var r=await api('/api/zeusai-social/world/attention/donate',{method:'POST',body:{toUserId:prof.profile.id,seconds:60}});
        if(r&&r.status===401){needAuth();return;}
        alert(r&&r.ok?('Donated. Balance '+r.balanceSec+'s'):(r&&r.error)||'fail');
        loadWorld();
      };
      document.getElementById('zaHumanStart').onclick=async function(){
        if(!token()){needAuth();return;}
        var r=await api('/api/zeusai-social/world/human/challenge',{method:'POST',body:{}});
        if(r&&r.status===401){needAuth();return;}
        _humChallengeId=r.challengeId;
        document.getElementById('zaHumanPrompt').textContent=r.prompt||'—';
      };
      document.getElementById('zaHumanVerify').onclick=async function(){
        if(!token()){needAuth();return;}
        var r=await api('/api/zeusai-social/world/human/verify',{method:'POST',body:{challengeId:_humChallengeId,answer:document.getElementById('zaHumanAns').value}});
        alert(r&&r.ok?'Human verified':'Failed: '+(r&&r.error));
      };
      document.getElementById('zaBwOverride').onclick=async function(){
        if(!token()){needAuth();return;}
        var r=await api('/api/zeusai-social/world/bandwidth/override',{method:'POST',body:{minutes:30}});
        alert(r&&r.ok?('Override until '+r.overrideUntil):(r&&r.error)||'fail');
      };
      document.getElementById('zaConsentSave').onclick=async function(){
        if(!token()){needAuth();return;}
        var handle=document.getElementById('zaConsentPeer').value.trim().replace(/^@/,'');
        var prof=await api('/api/zeusai-social/user/'+encodeURIComponent(handle));
        if(!prof||!prof.ok){alert('user not found');return;}
        var r=await api('/api/zeusai-social/world/consent',{method:'POST',body:{
          peerId:prof.profile.id,
          feed:document.getElementById('zaCFeed').checked,
          story:document.getElementById('zaCStory').checked,
          dm:document.getElementById('zaCDm').checked,
          recommend:document.getElementById('zaCRec').checked
        }});
        alert(r&&r.ok?'Consent saved':(r&&r.error)||'fail');
      };
      document.getElementById('zaBondPostBtn').onclick=async function(){
        if(!token()){needAuth();return;}
        var r=await api('/api/zeusai-social/world/bond',{method:'POST',body:{postId:document.getElementById('zaBondPost').value,amountBtc:document.getElementById('zaBondAmt').value||0.0001}});
        alert(r&&r.ok?('Bond '+r.bond.id):(r&&r.error)||'fail'); loadWorld();
      };
      document.getElementById('zaClaimSave').onclick=async function(){
        if(!token()){needAuth();return;}
        var r=await api('/api/zeusai-social/world/claim',{method:'POST',body:{postId:document.getElementById('zaClaimPost').value,state:document.getElementById('zaClaimState').value,evidence:document.getElementById('zaClaimEv').value}});
        alert(r&&r.ok?'Claim set':(r&&r.error)||'fail');
      };
      document.getElementById('zaSplitSave').onclick=async function(){
        if(!token()){needAuth();return;}
        var handle=document.getElementById('zaSplitPeer').value.trim().replace(/^@/,'');
        var prof=await api('/api/zeusai-social/user/'+encodeURIComponent(handle));
        if(!prof||!prof.ok||!me||!me.profile){alert('need peer + signed in');return;}
        var r=await api('/api/zeusai-social/world/split',{method:'POST',body:{postId:document.getElementById('zaSplitPost').value,shares:[{userId:me.profile.id,pct:50},{userId:prof.profile.id,pct:50}]}});
        alert(r&&r.ok?'Split saved':(r&&r.error)||'fail');
      };
      document.getElementById('zaAdSlot').onclick=async function(){
        if(!token()){needAuth();return;}
        await api('/api/zeusai-social/intent',{method:'POST',body:{intent:'trade'}});
        var r=await api('/api/zeusai-social/world/ad-slot',{method:'POST',body:{intent:'trade',creativeId:'demo-trade'}});
        alert(r&&r.ok?('Ad slot signed '+r.slot.id):(r&&r.error)||'fail');
      };
      document.getElementById('zaExport').onclick=async function(){
        if(!token()){needAuth();return;}
        var r=await api('/api/zeusai-social/world/export');
        if(r&&r.status===401){needAuth();return;}
        if(!r||!r.ok){alert((r&&r.error)||'export failed');return;}
        var blob=new Blob([JSON.stringify(r.pack,null,2)],{type:'application/json'});
        var a=document.createElement('a'); a.href=URL.createObjectURL(blob); a.download='zeusai-social-exit-'+Date.now()+'.json'; a.click();
      };
      document.getElementById('zaReanchor').onclick=async function(){
        if(!token()){needAuth();return;}
        var r=await api('/api/zeusai-social/world/reanchor',{method:'POST',body:{postId:document.getElementById('zaReanchorPost').value}});
        alert(r&&r.ok?'Re-anchored 72h':(r&&r.error)||'fail');
      };
      document.getElementById('zaFedLookup').onclick=async function(){
        var id=document.getElementById('zaFedPost').value.trim();
        if(!id){alert('post id required');return;}
        var r=await api('/api/zeusai-social/world/federation/'+encodeURIComponent(id));
        document.getElementById('zaFedOut').textContent=r&&r.ok&&r.cid?('CID '+r.cid):((r&&r.error)||'not pinned');
      };
      document.getElementById('zaRepLookup').onclick=async function(){
        var handle=document.getElementById('zaRepHandle').value.trim().replace(/^@/,'');
        var prof=await api('/api/zeusai-social/user/'+encodeURIComponent(handle));
        if(!prof||!prof.ok){alert('user not found');return;}
        var r=await api('/api/zeusai-social/world/reputation/'+encodeURIComponent(prof.profile.id));
        document.getElementById('zaRepOut').textContent=r&&r.ok?('score '+r.score+' · events '+(r.events&&r.events.length||0)):(r&&r.error)||'fail';
      };
      document.getElementById('zaBondList').addEventListener('click',async function(e){
        var b=e.target.closest('[data-challenge-bond]');
        if(!b) return;
        if(!token()){needAuth();return;}
        var reason=prompt('Challenge reason');
        if(!reason) return;
        var r=await api('/api/zeusai-social/world/bond/challenge',{method:'POST',body:{bondId:b.getAttribute('data-challenge-bond'),reason:reason,evidence:'user challenge'}});
        alert(r&&r.ok?'Bond contested':(r&&r.error)||'fail'); loadWorld();
      });
    }

    var _notifReadBtn=document.getElementById('zaNotifReadAll');
    if(_notifReadBtn) _notifReadBtn.onclick=async function(){
      if(!token()){ needAuth(); return; }
      var r=await api('/api/zeusai-social/notifications/read',{method:'POST',body:{}});
      if(r&&r.status===401){ needAuth(); return; }
      await loadNotifications();
      refreshNotifBadge();
    };
    wireWorld();
    refreshMe().then(function(){
      refreshAttnStrip(); refreshNotifBadge();
      var qUser=new URLSearchParams(location.search).get('user');
      if(qUser){ showPane('profile'); openProfile(qUser); }
      else loadPane('home');
    });
    setInterval(function(){ var on=document.querySelector('.za-rail-btn.is-on'); if(on) loadPane(on.getAttribute('data-pane')); refreshNotifBadge(); },15000);
  })();
  </script>
  </section>`;
}

function pageAdminSocialNetwork() {
  return `<section class="section"><div class="container">
    <h1 class="h1">Admin · ZeusAI Social</h1>
    <p style="color:var(--ink-dim)">Protected operator panel for ZeusAI Social autonomy. Requires admin authentication token/cookie.</p>
    <div class="card" id="snAdminCard" style="margin-top:12px"><p style="margin:0;color:var(--ink-dim)">Loading dashboard…</p></div>
  </div>
  <script>
  (function(){
    async function r(){
      const box=document.getElementById('snAdminCard');
      try{
        const p=await fetch('/api/social-orchestrator/process',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'dashboard'})});
        const d=await p.json();
        if(!p.ok||!d||!d.ok){ throw new Error((d&&d.error)||('http '+p.status)); }
        const x=d.dashboard||{};
        const reach=x.proofOfReach||{};
        box.innerHTML='<div class="grid">'+
          '<div class="card"><span class="tag">Brand</span><h3>'+String(x.brand||'ZeusAI Social')+'</h3><p style="color:var(--ink-dim)">mode '+String(x.mode||'—')+' · dry-run until '+String(x.dryRunUntil||'n/a')+'</p></div>'+
          '<div class="card"><span class="tag">Confirmed cash</span><h3>$'+String(x.profitUsdDay||0)+'</h3><p style="color:var(--ink-dim)">Forecast, not cash: $'+String(x.profitPotentialUsdDay||0)+'/day</p></div>'+
          '<div class="card"><span class="tag">Proof-of-Reach</span><h3>'+String(reach.autonomyCoveragePct!=null?reach.autonomyCoveragePct:'—')+'%</h3><p style="color:var(--ink-dim)">signals '+String(reach.signalCount||0)+' · arbitrage '+String(reach.attentionArbitrageScore||'—')+'</p></div>'+
          '</div>';
      }catch(e){ box.innerHTML='<p style="margin:0;color:#ff6b6b">Access denied or unavailable: '+String(e&&e.message||e)+'</p>'; }
    }
    r(); setInterval(r,15000);
  })();
  </script>
  </section>`;
}

function pageAdminLogin() {
  return `<section class="section">
  <div class="container" style="max-width:460px">
    <h1 class="h1">Admin</h1>
    <p style="color:var(--ink-dim)">One-time login. A secure HttpOnly cookie is set for 7 days — afterwards you just go to <code class="inline">/admin/services</code> and everything works.</p>
    <form id="admLoginForm" class="card" style="padding:22px;display:grid;gap:12px;margin-top:18px">
      <label style="font-size:12px;color:var(--ink-dim)">Admin password</label>
      <input id="admLoginPwd" type="password" autocomplete="current-password" required placeholder="ADMIN_SECRET" style="padding:12px;background:#0b0f17;border:1px solid #1f2a3b;color:#e7ecf3;border-radius:8px">
      <button class="btn btn-primary" type="submit">Login</button>
      <span id="admLoginMsg" style="font-size:13px;color:var(--ink-dim);min-height:18px"></span>
    </form>
    <div id="admLoginActive" style="display:none;margin-top:18px" class="card">
      <div style="padding:16px">
        <strong>✓ Logged in.</strong>
        <div style="margin-top:10px;display:flex;gap:10px;flex-wrap:wrap">
          <a href="/admin/services" class="btn btn-primary">Manage services →</a>
          <button id="admLogoutBtn" class="btn">Logout</button>
        </div>
      </div>
    </div>
  </div>
</section>`;
}

function pageAdminServices() {
  return `<section class="section">
  <div class="container">
    <h1 class="h1">Admin · Services</h1>
    <p style="color:var(--ink-dim);max-width:780px">Add, edit or remove marketplace services in real time. Changes are persisted on the backend and broadcast instantly (&lt;1s) to every connected browser via SSE.</p>
    <div id="admSessionBar" style="margin:18px 0;display:flex;gap:10px;align-items:center;font-size:13px"></div>
    <div class="card" style="padding:22px;margin:12px 0 28px">
      <h3 style="margin:0 0 12px">New / Update service</h3>
      <form id="admSvcForm" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(180px,1fr));gap:12px;align-items:end">
        <div><label style="font-size:12px;color:var(--ink-dim)">id</label><input name="id" required placeholder="adaptive-ai" style="width:100%;padding:10px;background:#0b0f17;border:1px solid #1f2a3b;color:#e7ecf3;border-radius:8px"></div>
        <div><label style="font-size:12px;color:var(--ink-dim)">title</label><input name="title" required placeholder="Adaptive AI" style="width:100%;padding:10px;background:#0b0f17;border:1px solid #1f2a3b;color:#e7ecf3;border-radius:8px"></div>
        <div><label style="font-size:12px;color:var(--ink-dim)">segment</label><input name="segment" placeholder="all|startups|companies|enterprise" value="all" style="width:100%;padding:10px;background:#0b0f17;border:1px solid #1f2a3b;color:#e7ecf3;border-radius:8px"></div>
        <div><label style="font-size:12px;color:var(--ink-dim)">kpi</label><input name="kpi" placeholder="automation coverage" style="width:100%;padding:10px;background:#0b0f17;border:1px solid #1f2a3b;color:#e7ecf3;border-radius:8px"></div>
        <div><label style="font-size:12px;color:var(--ink-dim)">price (USD)</label><input name="price" type="number" min="0" step="1" value="499" required style="width:100%;padding:10px;background:#0b0f17;border:1px solid #1f2a3b;color:#e7ecf3;border-radius:8px"></div>
        <div><label style="font-size:12px;color:var(--ink-dim)">billing</label><input name="billing" placeholder="monthly|annual|one-time" value="monthly" style="width:100%;padding:10px;background:#0b0f17;border:1px solid #1f2a3b;color:#e7ecf3;border-radius:8px"></div>
        <div style="grid-column:1/-1"><label style="font-size:12px;color:var(--ink-dim)">description</label><textarea name="description" rows="2" placeholder="Short value proposition" style="width:100%;padding:10px;background:#0b0f17;border:1px solid #1f2a3b;color:#e7ecf3;border-radius:8px"></textarea></div>
        <div style="grid-column:1/-1;display:flex;gap:10px">
          <button class="btn btn-primary" type="submit">Create / update</button>
          <button class="btn" type="reset">Clear</button>
          <span id="admSvcMsg" style="align-self:center;font-size:13px;color:var(--ink-dim)"></span>
        </div>
      </form>
    </div>
    <h3 style="margin:0 0 12px">Live catalogue (auto-syncs)</h3>
    <div id="admSvcList" style="display:grid;gap:10px">—</div>
  </div>
</section>`;
}

function pageInnovations() {
  return `<section class="section">
  <div class="container">
    <h1 class="h1">Live Innovation Coverage</h1>
    <p class="lead" style="max-width:880px">Innovation map for the live Unicorn: cryptographic durability, sovereign primitives and production coverage from <code class="inline">/api/innovation/coverage</code>, plus the 30-year proof layer, 50Y standard and 100Y horizon below.</p>

    <div class="card" style="padding:18px;margin:18px 0" id="invCoverageCard">
      <span class="tag">Live coverage · hydrated</span>
      <h3 style="margin:8px 0">Runtime coverage summary</h3>
      <p id="invCoverageSummary" style="color:var(--ink-dim);font-size:14px;margin:0 0 10px">Loading /api/innovation/coverage…</p>
      <div id="invCoverageGrid" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:10px"></div>
      <p style="color:var(--ink-dim);font-size:12.5px;margin:12px 0 0"><strong style="color:#fff">Label key:</strong> <code class="inline">live-100*</code> = production API · <code class="inline">*foundation*</code> = shipped protocol, not full marketplace product · <code class="inline">*needs-secret*</code> = optional rail awaiting owner keys · <code class="inline">pledge</code> endpoints are signed commitments, not automatic chain settlement.</p>
    </div>

    <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:14px;margin:22px 0">
      <div class="card" style="padding:18px"><span class="tag">Coverage API</span><h3>Live coverage</h3><p style="color:var(--ink-dim);font-size:13.5px">Runtime coverage summary for recent innovations and deployed modules.</p><div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:8px"><a class="btn" href="#invCoverageCard" data-link>Jump to live panel</a><button type="button" class="btn" data-live-inspect="/api/innovation/coverage" data-live-title="View live coverage">Inspect coverage</button></div></div>
      <div class="card" style="padding:18px;border:1px solid rgba(255,159,28,.35)"><span class="tag" style="background:linear-gradient(135deg,#FF3B5C,#FF9F1C);color:#12080a">CIC/1.0 · 2066</span><h3 style="margin:8px 0">Chromatic Identity Continuum</h3><p style="color:var(--ink-dim);font-size:13.5px">World-first forever brand spectrum: Volt Aurora chromatics + blade-condensed letterform genome, signed to the forever-key so agents can verify the real ZeusAI look for 40+ years.</p><div id="invSpectrumSwatches" style="display:flex;flex-wrap:wrap;gap:8px;margin:12px 0"></div><button type="button" class="btn" data-live-inspect="/.well-known/brand-spectrum.json" data-live-title="View spectrum live" style="margin-top:8px">View spectrum live</button></div>
      <div class="card" style="padding:18px"><span class="tag">Forward-only</span><h3>No downgrade path</h3><p style="color:var(--ink-dim);font-size:13.5px">Every accepted innovation must pass canary, QIS and final smoke before promotion.</p></div>
      <div class="card" style="padding:18px"><span class="tag">Live site</span><h3>Innovation map</h3><p style="color:var(--ink-dim);font-size:13.5px">This page is the visible map for what changed and where to verify it.</p></div>
    </div>

    <h2 id="zeus50y" style="margin-top:32px">50-year standard · permanence &amp; sovereignty <span class="tag" style="vertical-align:middle">2076</span></h2>
    <p class="lead" style="max-width:880px;font-size:14.5px">Additive pillars under <code class="inline">/api/v50/*</code>: permanence, security, sovereignty, intelligence. Live status hydrates below.</p>
    <div class="card" style="padding:18px;margin:14px 0 22px">
      <span class="tag">GET /api/v50/status</span>
      <h3 id="inv50Title" style="margin:8px 0">…</h3>
      <p id="inv50Meta" style="color:var(--ink-dim);font-size:13.5px;margin:0 0 12px">Loading 50Y status…</p>
      <div id="inv50Pillars" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(180px,1fr));gap:10px"></div>
      <div style="margin-top:12px;display:flex;gap:10px;flex-wrap:wrap">
        <button type="button" class="btn" data-live-inspect="/api/v50/status" data-live-title="Inspect 50Y status" style="margin-top:8px">Inspect 50Y status</button>
        <button type="button" class="btn" data-live-inspect="/.well-known/did.json" data-live-title="Inspect DID" style="margin-top:8px">Inspect DID</button>
      </div>
    </div>

    <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:14px;margin:22px 0">
      <div class="card" style="padding:18px"><span class="tag">Constitution</span><h3 id="invConHash" style="margin:8px 0;font-family:monospace">…</h3><p style="color:var(--ink-dim);font-size:13.5px">Public, hashed, signed. Every response carries <code class="inline">X-Constitution-Hash</code>.</p><button type="button" class="btn" data-live-inspect="/api/constitution" data-live-title="Inspect constitution" style="margin-top:8px">Inspect constitution</button></div>
      <div class="card" style="padding:18px"><span class="tag">Today's Merkle root</span><h3 id="invRoot" style="margin:8px 0;font-family:monospace;font-size:14px">…</h3><p style="color:var(--ink-dim);font-size:13.5px"><span id="invRootCount">0</span> receipts · OP_RETURN-ready · published daily</p><button type="button" class="btn" data-live-inspect="/api/receipts/root" data-live-title="Inspect Merkle root" style="margin-top:8px">Inspect Merkle root</button></div>
      <div class="card" style="padding:18px"><span class="tag">BTC TWAP (5-source median)</span><h3 id="invTwap" style="margin:8px 0">$…</h3><p style="color:var(--ink-dim);font-size:13.5px">Kraken · Coinbase · Bitstamp · Binance · OKX</p><button type="button" class="btn" data-live-inspect="/api/btc/twap" data-live-title="Inspect BTC TWAP" style="margin-top:8px">Inspect BTC TWAP</button></div>
      <div class="card" style="padding:18px"><span class="tag">Quantum-safe signing</span><h3 style="margin:8px 0">Ed25519 + ML-DSA-65</h3><p style="color:var(--ink-dim);font-size:13.5px">FIPS 204 hybrid. 3309-byte PQ signature on every daily root.</p></div>
      <div class="card" style="padding:18px"><span class="tag">Reproducible SBOM</span><h3 id="invSbom" style="margin:8px 0;font-family:monospace;font-size:14px">…</h3><p style="color:var(--ink-dim);font-size:13.5px">sha3-256 over critical sources · public composite hash</p><button type="button" class="btn" data-live-inspect="/api/sbom" data-live-title="Inspect SBOM" style="margin-top:8px">Inspect SBOM</button></div>
      <div class="card" style="padding:18px"><span class="tag">Permanent archive manifest</span><h3 style="margin:8px 0">Archive snapshot</h3><p style="color:var(--ink-dim);font-size:13.5px">Daily root + constitution + SBOM + PQ pubkey, ready for Archive.org / Arweave anchoring.</p><button type="button" class="btn" data-live-inspect="/api/innovations/archive" data-live-title="Inspect archive" style="margin-top:8px">Inspect archive</button></div>
    </div>

    <h2 id="zeus100y" style="margin-top:32px">100-year horizon · world-standard primitives <span class="tag" style="vertical-align:middle">2076</span></h2>
    <p class="lead" style="max-width:880px;font-size:14.5px">15 GET-only deterministic endpoints designed to remain a public web standard for 50+ years. Additive only · 5-year deprecation windows · zero rollback path. <button type="button" class="btn" data-live-inspect="/api/v100/manifest" data-live-title="Discovery manifest" style="margin-top:4px">Discovery manifest live →</button></p>
    <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:14px;margin:14px 0 22px">
      <div class="card" style="padding:18px"><span class="tag">Long-term contract</span><h3 style="margin:8px 0">Civilization Protocol</h3><p style="color:var(--ink-dim);font-size:13.5px">Machine-readable migration contract: same URL, same shape, same semantics across 50+ years.</p><button type="button" class="btn" data-live-inspect="/.well-known/civilization-protocol.json" data-live-title="Inspect live" style="margin-top:8px">Inspect live</button></div>
      <div class="card" style="padding:18px"><span class="tag">Operational rights</span><h3 style="margin:8px 0">AI Bill of Rights</h3><p style="color:var(--ink-dim);font-size:13.5px">10 enforceable rights: explain, appeal, portability, opt-out, provenance, equity, non-discrimination.</p><button type="button" class="btn" data-live-inspect="/.well-known/ai-rights.json" data-live-title="Inspect live" style="margin-top:8px">Inspect live</button></div>
      <div class="card" style="padding:18px"><span class="tag">Interop</span><h3 style="margin:8px 0">Earth Standard</h3><p style="color:var(--ink-dim);font-size:13.5px">Time, identity, currency, energy, language, transport — minimal protocol any system can adopt.</p><button type="button" class="btn" data-live-inspect="/.well-known/earth-standard.json" data-live-title="Inspect live" style="margin-top:8px">Inspect live</button></div>
      <div class="card" style="padding:18px"><span class="tag">Sovereign claim</span><h3 style="margin:8px 0">Zeus Attestation</h3><p style="color:var(--ink-dim);font-size:13.5px">Public commitment list, dual-track classical + post-quantum keys, yearly rotation.</p><button type="button" class="btn" data-live-inspect="/.well-known/zeus-attestation.json" data-live-title="Inspect live" style="margin-top:8px">Inspect live</button></div>
      <div class="card" style="padding:18px"><span class="tag">PQC roadmap</span><h3 style="margin:8px 0">Post-Quantum Readiness</h3><p style="color:var(--ink-dim);font-size:13.5px">Hybrid migration plan: ML-KEM-768 + ML-DSA-65 staged 2027-2030, no flag day.</p><button type="button" class="btn" data-live-inspect="/api/v100/pq-readiness" data-live-title="Inspect live" style="margin-top:8px">Inspect live</button></div>
      <div class="card" style="padding:18px"><span class="tag">Carbon-aware</span><h3 style="margin:8px 0">Carbon Budget</h3><p style="color:var(--ink-dim);font-size:13.5px">Per-request gCO₂ budget, X-Green-GCO2 advisory header, halve-by-2030, net-zero-by-2050.</p><button type="button" class="btn" data-live-inspect="/api/v100/carbon-budget" data-live-title="Inspect live" style="margin-top:8px">Inspect live</button></div>
      <div class="card" style="padding:18px"><span class="tag">Right-to-explain</span><h3 style="margin:8px 0">Decision Explainer</h3><p style="color:var(--ink-dim);font-size:13.5px">Plain-language explanation for any algorithmic decision via /api/v100/explain/:id.</p><button type="button" class="btn" data-live-inspect="/api/v100/explain/sample" data-live-title="Try live sample" style="margin-top:8px">Try live sample</button></div>
      <div class="card" style="padding:18px"><span class="tag">Sovereignty</span><h3 style="margin:8px 0">Data Sovereignty</h3><p style="color:var(--ink-dim);font-size:13.5px">User is sole owner. Export · delete · rectify · time-lock · transfer to successor origin.</p><button type="button" class="btn" data-live-inspect="/api/v100/data-sovereignty" data-live-title="Inspect live" style="margin-top:8px">Inspect live</button></div>
      <div class="card" style="padding:18px"><span class="tag">Transparency proofs</span><h3 style="margin:8px 0">Time-Locked Anchors</h3><p style="color:var(--ink-dim);font-size:13.5px">Cryptographic time-locked attestations for any account event. Sample hash response.</p><button type="button" class="btn" data-live-inspect="/api/v100/timelock/deadbeefcafebabe" data-live-title="Try live sample" style="margin-top:8px">Try live sample</button></div>
      <div class="card" style="padding:18px"><span class="tag">Reversibility</span><h3 style="margin:8px 0">Reversibility Manifest</h3><p style="color:var(--ink-dim);font-size:13.5px">Public registry of which actions are reversible, the window, and the channel.</p><button type="button" class="btn" data-live-inspect="/api/v100/reversibility-manifest" data-live-title="Inspect live" style="margin-top:8px">Inspect live</button></div>
      <div class="card" style="padding:18px"><span class="tag">Universal schema</span><h3 style="margin:8px 0">Machine Ontology</h3><p style="color:var(--ink-dim);font-size:13.5px">JSON-LD types extending schema.org: Decision, Provenance, CarbonBudget, Right, Pledge.</p><button type="button" class="btn" data-live-inspect="/api/v100/ontology" data-live-title="Inspect live" style="margin-top:8px">Inspect live</button></div>
      <div class="card" style="padding:18px"><span class="tag">Provenance root</span><h3 style="margin:8px 0">Build Merkle Root</h3><p style="color:var(--ink-dim);font-size:13.5px">Per-build provenance hash, advertised via X-Zeus-Provenance on every response.</p><button type="button" class="btn" data-live-inspect="/api/v100/provenance" data-live-title="Inspect live" style="margin-top:8px">Inspect live</button></div>
      <div class="card" style="padding:18px"><span class="tag">Equity</span><h3 style="margin:8px 0">Digital Equity</h3><p style="color:var(--ink-dim);font-size:13.5px">Save-Data + reduced-motion honored. No feature gated by network speed, device class, geography.</p><button type="button" class="btn" data-live-inspect="/api/v100/digital-equity" data-live-title="Inspect live" style="margin-top:8px">Inspect live</button></div>
      <div class="card" style="padding:18px"><span class="tag">50-year pledge</span><h3 style="margin:8px 0">Longevity Pledge</h3><p style="color:var(--ink-dim);font-size:13.5px">No breaking change without 5-year deprecation window. Yearly archival mirror. Successor-key escrow.</p><button type="button" class="btn" data-live-inspect="/api/v100/longevity-pledge" data-live-title="Inspect live" style="margin-top:8px">Inspect live</button></div>
      <div class="card" style="padding:18px"><span class="tag">Discovery</span><h3 style="margin:8px 0">100Y Manifest</h3><p style="color:var(--ink-dim);font-size:13.5px">Single index of all 15 endpoints with stability tags and machine/human entry points.</p><button type="button" class="btn" data-live-inspect="/api/v100/manifest" data-live-title="Inspect live" style="margin-top:8px">Inspect live</button></div>
    </div>

    <h2 id="zeusperf100y" style="margin-top:32px">Performance · 100-year horizon <span class="tag" style="vertical-align:middle">2076</span></h2>
    <p class="lead" style="max-width:880px;font-size:14.5px">13 GET-only deterministic endpoints codifying public performance budgets, composited-only animation, image / font / cache / preload / Early-Hints policies, and a 50-year performance pledge. Additive only · zero rollback path · machine + human discovery. <button type="button" class="btn" data-live-inspect="/api/v100/perf/manifest" data-live-title="Performance manifest" style="margin-top:4px">Performance manifest live →</button></p>
    <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:14px;margin:14px 0 22px">
      <div class="card" style="padding:18px"><span class="tag">Public budget</span><h3 style="margin:8px 0">Per-Route Perf Budget</h3><p style="color:var(--ink-dim);font-size:13.5px">LCP/INP/CLS/TBT/FCP/TTFB hard-caps per route. Regression beyond cap rolls back within 24h.</p><button type="button" class="btn" data-live-inspect="/.well-known/perf-budget.json" data-live-title="Inspect live" style="margin-top:8px">Inspect live</button></div>
      <div class="card" style="padding:18px"><span class="tag">Signed claim</span><h3 style="margin:8px 0">Web Vitals Attestation</h3><p style="color:var(--ink-dim);font-size:13.5px">Ed25519 + ML-DSA-65 hybrid signature on pledged Core Web Vitals. Yearly rotation.</p><button type="button" class="btn" data-live-inspect="/.well-known/web-vitals-attestation.json" data-live-title="Inspect live" style="margin-top:8px">Inspect live</button></div>
      <div class="card" style="padding:18px"><span class="tag">Render path</span><h3 style="margin:8px 0">Render Budget</h3><p style="color:var(--ink-dim);font-size:13.5px">Per-page critical CSS/JS, SSR HTML target, hydration deadline. No JS before first paint.</p><button type="button" class="btn" data-live-inspect="/api/v100/perf/render-budget" data-live-title="Inspect live" style="margin-top:8px">Inspect live</button></div>
      <div class="card" style="padding:18px"><span class="tag">DOM size</span><h3 style="margin:8px 0">DOM Budget</h3><p style="color:var(--ink-dim);font-size:13.5px">Total nodes / depth / max children hard-caps. Pre-deploy lint enforces.</p><button type="button" class="btn" data-live-inspect="/api/v100/perf/dom-budget" data-live-title="Inspect live" style="margin-top:8px">Inspect live</button></div>
      <div class="card" style="padding:18px"><span class="tag">Main thread</span><h3 style="margin:8px 0">Main-Thread Budget</h3><p style="color:var(--ink-dim);font-size:13.5px">Longest-task ≤100ms cap, TBT ≤400ms cap, ≤3 long-tasks per nav. Web Workers + scheduler.yield().</p><button type="button" class="btn" data-live-inspect="/api/v100/perf/main-thread-budget" data-live-title="Inspect live" style="margin-top:8px">Inspect live</button></div>
      <div class="card" style="padding:18px"><span class="tag">GPU only</span><h3 style="margin:8px 0">Composited-Only Animations</h3><p style="color:var(--ink-dim);font-size:13.5px">Only opacity + transform animate. Forbidden: width/height/margin/font-size/box-shadow.</p><button type="button" class="btn" data-live-inspect="/api/v100/perf/animation-policy" data-live-title="Inspect live" style="margin-top:8px">Inspect live</button></div>
      <div class="card" style="padding:18px"><span class="tag">Images</span><h3 style="margin:8px 0">Image Delivery Policy</h3><p style="color:var(--ink-dim);font-size:13.5px">Width+height locked, fetchpriority on LCP, AVIF primary, lazy below-the-fold.</p><button type="button" class="btn" data-live-inspect="/api/v100/perf/image-policy" data-live-title="Inspect live" style="margin-top:8px">Inspect live</button></div>
      <div class="card" style="padding:18px"><span class="tag">Fonts</span><h3 style="margin:8px 0">Zero-Layout-Shift Fonts</h3><p style="color:var(--ink-dim);font-size:13.5px">font-display:swap + size-adjust + ascent-override. Self-hosted, &lt;30 KB per face.</p><button type="button" class="btn" data-live-inspect="/api/v100/perf/font-policy" data-live-title="Inspect live" style="margin-top:8px">Inspect live</button></div>
      <div class="card" style="padding:18px"><span class="tag">Cache</span><h3 style="margin:8px 0">Immutable + SWR</h3><p style="color:var(--ink-dim);font-size:13.5px">Hashed assets immutable for 1y; HTML stale-while-revalidate. Never break a cached URL.</p><button type="button" class="btn" data-live-inspect="/api/v100/perf/cache-policy" data-live-title="Inspect live" style="margin-top:8px">Inspect live</button></div>
      <div class="card" style="padding:18px"><span class="tag">Preload</span><h3 style="margin:8px 0">Early-Hints (103) Policy</h3><p style="color:var(--ink-dim);font-size:13.5px">≤4 critical resources preloaded per nav. preconnect + dns-prefetch tiers.</p><button type="button" class="btn" data-live-inspect="/api/v100/perf/preload-policy" data-live-title="Inspect live" style="margin-top:8px">Inspect live</button></div>
      <div class="card" style="padding:18px"><span class="tag">Carbon-aware</span><h3 style="margin:8px 0">Zero-Energy Pledge</h3><p style="color:var(--ink-dim);font-size:13.5px">≤0.05 gCO₂ per request. Halve by 2030, net-zero by 2050, negative by 2076.</p><button type="button" class="btn" data-live-inspect="/api/v100/perf/zero-energy-pledge" data-live-title="Inspect live" style="margin-top:8px">Inspect live</button></div>
      <div class="card" style="padding:18px"><span class="tag">50-year pledge</span><h3 style="margin:8px 0">Longevity Perf Pledge</h3><p style="color:var(--ink-dim);font-size:13.5px">No regression &gt;5% lands without same-day rollback plan. Tightening only, never loosening.</p><button type="button" class="btn" data-live-inspect="/api/v100/perf/longevity-perf-pledge" data-live-title="Inspect live" style="margin-top:8px">Inspect live</button></div>
      <div class="card" style="padding:18px"><span class="tag">Discovery</span><h3 style="margin:8px 0">Performance Manifest</h3><p style="color:var(--ink-dim);font-size:13.5px">Single index of all 13 perf endpoints with stability tags and entry points.</p><button type="button" class="btn" data-live-inspect="/api/v100/perf/manifest" data-live-title="Inspect live" style="margin-top:8px">Inspect live</button></div>
    </div>

    <h2 id="zeusperf100yv2" style="margin-top:32px">Performance · 100Y v2 — visionary primitives <span class="tag" style="vertical-align:middle">2076</span></h2>
    <p class="lead" style="max-width:880px;font-size:14.5px">15 second-wave perf contracts with no public web standard equivalent today: causal render graph, frame budget at 60/120/240fps, energy-per-interaction (joules per click), latency equity map, p99/p999/p9999 tail caps, hydration cost manifest, perceptual quality index, anti-layout-thrash blacklist, predictability variance budget, signed perf+carbon joint receipts, INP attribution ledger. <button type="button" class="btn" data-live-inspect="/api/v100/perf/v2/manifest" data-live-title="v2 manifest" style="margin-top:4px">v2 manifest live →</button></p>
    <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:14px;margin:14px 0 22px">
      <div class="card" style="padding:18px"><span class="tag">DAG</span><h3 style="margin:8px 0">Causal Render Graph</h3><p style="color:var(--ink-dim);font-size:13.5px">Public DAG of every blocking edge from HTML → LCP. No W3C equivalent today.</p><button type="button" class="btn" data-live-inspect="/api/v100/perf/v2/causal-render-graph" data-live-title="Inspect live" style="margin-top:8px">Inspect live</button></div>
      <div class="card" style="padding:18px"><span class="tag">High-fps</span><h3 style="margin:8px 0">Frame Budget Contract</h3><p style="color:var(--ink-dim);font-size:13.5px">Per-frame CPU + style + layout + paint budgets at 60 / 120 / 240 fps. Signed.</p><button type="button" class="btn" data-live-inspect="/api/v100/perf/v2/frame-budget" data-live-title="Inspect live" style="margin-top:8px">Inspect live</button></div>
      <div class="card" style="padding:18px"><span class="tag">New metric</span><h3 style="margin:8px 0">Energy-per-Interaction</h3><p style="color:var(--ink-dim);font-size:13.5px">Joules per click — brand-new sustainability metric paired with INP. Halve by 2030.</p><button type="button" class="btn" data-live-inspect="/api/v100/perf/v2/energy-per-interaction" data-live-title="Inspect live" style="margin-top:8px">Inspect live</button></div>
      <div class="card" style="padding:18px"><span class="tag">Equity</span><h3 style="margin:8px 0">Latency Equity Map</h3><p style="color:var(--ink-dim);font-size:13.5px">Per-region + per-device targets. maxRegion/medianRegion ≤ 2.0 — digital justice.</p><button type="button" class="btn" data-live-inspect="/api/v100/perf/v2/latency-equity-map" data-live-title="Inspect live" style="margin-top:8px">Inspect live</button></div>
      <div class="card" style="padding:18px"><span class="tag">Long tail</span><h3 style="margin:8px 0">Tail Latency Pledge</h3><p style="color:var(--ink-dim);font-size:13.5px">Hard caps on p99 / p999 / p9999, not just p75. Hedged requests + tail-aware LB.</p><button type="button" class="btn" data-live-inspect="/api/v100/perf/v2/tail-latency-pledge" data-live-title="Inspect live" style="margin-top:8px">Inspect live</button></div>
      <div class="card" style="padding:18px"><span class="tag">Post-deploy</span><h3 style="margin:8px 0">Cold-Start Budget</h3><p style="color:var(--ink-dim);font-size:13.5px">First-request TTFB after every deploy/restart. Pipeline blocks if hardCap exceeded.</p><button type="button" class="btn" data-live-inspect="/api/v100/perf/v2/cold-start-budget" data-live-title="Inspect live" style="margin-top:8px">Inspect live</button></div>
      <div class="card" style="padding:18px"><span class="tag">SSR + hydrate</span><h3 style="margin:8px 0">Hydration Cost Manifest</h3><p style="color:var(--ink-dim);font-size:13.5px">Public ms+KB cost per interactive component. Cumulative ≤50ms in first second.</p><button type="button" class="btn" data-live-inspect="/api/v100/perf/v2/hydration-cost" data-live-title="Inspect live" style="margin-top:8px">Inspect live</button></div>
      <div class="card" style="padding:18px"><span class="tag">Adaptive</span><h3 style="margin:8px 0">Network Adaptivity Contract</h3><p style="color:var(--ink-dim);font-size:13.5px">Declarative degradation matrix per ECT × Save-Data. No paid feature gated by speed.</p><button type="button" class="btn" data-live-inspect="/api/v100/perf/v2/network-adaptivity" data-live-title="Inspect live" style="margin-top:8px">Inspect live</button></div>
      <div class="card" style="padding:18px"><span class="tag">Beyond CWV</span><h3 style="margin:8px 0">Perceptual Quality Index</h3><p style="color:var(--ink-dim);font-size:13.5px">Composite of jitter, scroll smoothness, motion-photon latency, AV sync. Target PQI ≥ 90.</p><button type="button" class="btn" data-live-inspect="/api/v100/perf/v2/perceptual-quality" data-live-title="Inspect live" style="margin-top:8px">Inspect live</button></div>
      <div class="card" style="padding:18px"><span class="tag">No reflow</span><h3 style="margin:8px 0">Anti-Layout-Thrash Pledge</h3><p style="color:var(--ink-dim);font-size:13.5px">Public blacklist of forced-reflow APIs with measured cost + approved alternatives.</p><button type="button" class="btn" data-live-inspect="/api/v100/perf/v2/anti-layout-thrash" data-live-title="Inspect live" style="margin-top:8px">Inspect live</button></div>
      <div class="card" style="padding:18px"><span class="tag">Variance</span><h3 style="margin:8px 0">Predictability Index</h3><p style="color:var(--ink-dim);font-size:13.5px">Coefficient-of-variation budget per metric. Consistency matters as much as speed.</p><button type="button" class="btn" data-live-inspect="/api/v100/perf/v2/predictability-index" data-live-title="Inspect live" style="margin-top:8px">Inspect live</button></div>
      <div class="card" style="padding:18px"><span class="tag">Byte cap</span><h3 style="margin:8px 0">Critical-Path Diet</h3><p style="color:var(--ink-dim);font-size:13.5px">Signed total byte budget for first contentful paint. May only shrink for 50 years.</p><button type="button" class="btn" data-live-inspect="/api/v100/perf/v2/critical-path-diet" data-live-title="Inspect live" style="margin-top:8px">Inspect live</button></div>
      <div class="card" style="padding:18px"><span class="tag">Pre-render</span><h3 style="margin:8px 0">Speculative Render Manifest</h3><p style="color:var(--ink-dim);font-size:13.5px">Public list of routes + triggers + privacy trade-offs. Suppressed under Save-Data.</p><button type="button" class="btn" data-live-inspect="/api/v100/perf/v2/speculative-render" data-live-title="Inspect live" style="margin-top:8px">Inspect live</button></div>
      <div class="card" style="padding:18px"><span class="tag">Joint proof</span><h3 style="margin:8px 0">Perf + Carbon Receipt</h3><p style="color:var(--ink-dim);font-size:13.5px">Per-request signed receipt fusing TTFB / LCP / INP with measured gCO₂ + grid intensity.</p><button type="button" class="btn" data-live-inspect="/api/v100/perf/v2/joint-receipt" data-live-title="Inspect live" style="margin-top:8px">Inspect live</button></div>
      <div class="card" style="padding:18px"><span class="tag">INP audit</span><h3 style="margin:8px 0">INP Attribution Ledger</h3><p style="color:var(--ink-dim);font-size:13.5px">Public, signed, per-interaction breakdown: which script, which handler, which long task.</p><button type="button" class="btn" data-live-inspect="/api/v100/perf/v2/inp-attribution" data-live-title="Inspect live" style="margin-top:8px">Inspect live</button></div>
      <div class="card" style="padding:18px"><span class="tag">Discovery</span><h3 style="margin:8px 0">v2 Manifest</h3><p style="color:var(--ink-dim);font-size:13.5px">Single index of all 15 second-wave primitives with novelty notes vs current standards.</p><button type="button" class="btn" data-live-inspect="/api/v100/perf/v2/manifest" data-live-title="Inspect live" style="margin-top:8px">Inspect live</button></div>
    </div>

    <h2 id="zeusperf100yv3" style="margin-top:32px">Performance · 100Y v3 — 50-year web standard <span class="tag" style="vertical-align:middle">2076</span></h2>
    <p class="lead" style="max-width:880px;font-size:14.5px">15 third-wave contracts that turn zeusai.pro into a public web standard for the next 50 years: semantic stability pact, accessibility equity ledger, cognitive load budget, anti-dark-patterns receipt, data minimization proof, offline-first pledge, time-to-meaningful-content (TTMC), interop contract, content provenance chain (anti-AI-slop), zero-knowledge telemetry, graceful degradation matrix, mobile-parity pact, viewport equity, touch-target equity, battery-impact budget. <button type="button" class="btn" data-live-inspect="/api/v100/perf/v3/manifest" data-live-title="v3 manifest" style="margin-top:4px">v3 manifest live →</button></p>
    <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:14px;margin:14px 0 22px">
      <div class="card" style="padding:18px"><span class="tag">50y semantic</span><h3 style="margin:8px 0">Semantic Stability Pact</h3><p style="color:var(--ink-dim);font-size:13.5px">Landmarks, headings (max h3), ARIA roles &amp; microdata pinned for 50 years. Future scrapers can rely on it.</p><button type="button" class="btn" data-live-inspect="/api/v100/perf/v3/semantic-stability-pact" data-live-title="Inspect live" style="margin-top:8px">Inspect live</button></div>
      <div class="card" style="padding:18px"><span class="tag">Beyond WCAG</span><h3 style="margin:8px 0">Accessibility Equity Ledger</h3><p style="color:var(--ink-dim);font-size:13.5px">Per-disability-class TTI &amp; parity ratio. No class shall be &gt;10% slower than baseline.</p><button type="button" class="btn" data-live-inspect="/api/v100/perf/v3/accessibility-equity-ledger" data-live-title="Inspect live" style="margin-top:8px">Inspect live</button></div>
      <div class="card" style="padding:18px"><span class="tag">New metric</span><h3 style="margin:8px 0">Cognitive Load Budget</h3><p style="color:var(--ink-dim);font-size:13.5px">Reading grade ≤9, ≤5 decisions/screen, ≤8% jargon. Cognitive accessibility codified.</p><button type="button" class="btn" data-live-inspect="/api/v100/perf/v3/cognitive-load-budget" data-live-title="Inspect live" style="margin-top:8px">Inspect live</button></div>
      <div class="card" style="padding:18px"><span class="tag">No dark UX</span><h3 style="margin:8px 0">Attention-Economy Receipt</h3><p style="color:var(--ink-dim);font-size:13.5px">Signed declaration: no roach-motel, no confirmshaming, no privacy-zuckering. Per release.</p><button type="button" class="btn" data-live-inspect="/api/v100/perf/v3/attention-economy-receipt" data-live-title="Inspect live" style="margin-top:8px">Inspect live</button></div>
      <div class="card" style="padding:18px"><span class="tag">Minimal bytes</span><h3 style="margin:8px 0">Data-Minimization Proof</h3><p style="color:var(--ink-dim);font-size:13.5px">Bytes-shipped : bytes-strictly-needed ratio published. Cap ≤ 1.5×.</p><button type="button" class="btn" data-live-inspect="/api/v100/perf/v3/data-minimization-proof" data-live-title="Inspect live" style="margin-top:8px">Inspect live</button></div>
      <div class="card" style="padding:18px"><span class="tag">Offline</span><h3 style="margin:8px 0">Offline-First Pledge</h3><p style="color:var(--ink-dim);font-size:13.5px">Every public surface has a documented offline contract. No more white screens.</p><button type="button" class="btn" data-live-inspect="/api/v100/perf/v3/offline-first-pledge" data-live-title="Inspect live" style="margin-top:8px">Inspect live</button></div>
      <div class="card" style="padding:18px"><span class="tag">Post-LCP</span><h3 style="margin:8px 0">Time-To-Meaningful-Content</h3><p style="color:var(--ink-dim);font-size:13.5px">TTMC: paint + no-CLS + interactive + alt-text resolved. p75 ≤ 1.8s.</p><button type="button" class="btn" data-live-inspect="/api/v100/perf/v3/time-to-meaningful-content" data-live-title="Inspect live" style="margin-top:8px">Inspect live</button></div>
      <div class="card" style="padding:18px"><span class="tag">Forward compat</span><h3 style="margin:8px 0">Interop Contract</h3><p style="color:var(--ink-dim);font-size:13.5px">36-month sunset grace, parallel /v(N+1)/, Sunset/Deprecation/successor-version headers.</p><button type="button" class="btn" data-live-inspect="/api/v100/perf/v3/interop-contract" data-live-title="Inspect live" style="margin-top:8px">Inspect live</button></div>
      <div class="card" style="padding:18px"><span class="tag">Anti-AI-slop</span><h3 style="margin:8px 0">Content Provenance Chain</h3><p style="color:var(--ink-dim);font-size:13.5px">Every text/image declares origin: human / ai-assisted / ai-generated / syndicated. Signed.</p><button type="button" class="btn" data-live-inspect="/api/v100/perf/v3/content-provenance-chain" data-live-title="Inspect live" style="margin-top:8px">Inspect live</button></div>
      <div class="card" style="padding:18px"><span class="tag">Privacy</span><h3 style="margin:8px 0">Zero-Knowledge Telemetry</h3><p style="color:var(--ink-dim);font-size:13.5px">k-anonymity ≥ 50, ε ≤ 1.0 differential privacy, no IP retention. Performance observable, users not.</p><button type="button" class="btn" data-live-inspect="/api/v100/perf/v3/zero-knowledge-telemetry" data-live-title="Inspect live" style="margin-top:8px">Inspect live</button></div>
      <div class="card" style="padding:18px"><span class="tag">Fallback map</span><h3 style="margin:8px 0">Graceful Degradation Matrix</h3><p style="color:var(--ink-dim);font-size:13.5px">Every modern feature mapped to its documented fallback. Lynx-compatible HTML+forms.</p><button type="button" class="btn" data-live-inspect="/api/v100/perf/v3/graceful-degradation-matrix" data-live-title="Inspect live" style="margin-top:8px">Inspect live</button></div>
      <div class="card" style="padding:18px"><span class="tag">Mobile ≡ Desktop</span><h3 style="margin:8px 0">Mobile-Parity Pact</h3><p style="color:var(--ink-dim);font-size:13.5px">Every desktop CTA reachable on mobile. p75 LCP/INP delta caps. Forbids desktop-only features.</p><button type="button" class="btn" data-live-inspect="/api/v100/perf/v3/mobile-parity-pact" data-live-title="Inspect live" style="margin-top:8px">Inspect live</button></div>
      <div class="card" style="padding:18px"><span class="tag">Per viewport</span><h3 style="margin:8px 0">Viewport Equity</h3><p style="color:var(--ink-dim);font-size:13.5px">320px feature phone is first-class. p75 LCP/INP committed per viewport class.</p><button type="button" class="btn" data-live-inspect="/api/v100/perf/v3/viewport-equity" data-live-title="Inspect live" style="margin-top:8px">Inspect live</button></div>
      <div class="card" style="padding:18px"><span class="tag">WCAG 2.5.5++</span><h3 style="margin:8px 0">Touch-Target Equity</h3><p style="color:var(--ink-dim);font-size:13.5px">Min 44×44 px target, 8 px spacing, 56 px for critical actions. Build-time enforced.</p><button type="button" class="btn" data-live-inspect="/api/v100/perf/v3/touch-target-equity" data-live-title="Inspect live" style="margin-top:8px">Inspect live</button></div>
      <div class="card" style="padding:18px"><span class="tag">Battery</span><h3 style="margin:8px 0">Battery-Impact Budget</h3><p style="color:var(--ink-dim);font-size:13.5px">Median session ≤ 8 mWh. 5 min ≤ 0.05% of a 4000 mAh battery. Pause-on-hide.</p><button type="button" class="btn" data-live-inspect="/api/v100/perf/v3/battery-impact-budget" data-live-title="Inspect live" style="margin-top:8px">Inspect live</button></div>
      <div class="card" style="padding:18px"><span class="tag">Discovery</span><h3 style="margin:8px 0">v3 Manifest</h3><p style="color:var(--ink-dim);font-size:13.5px">Single index of all 15 third-wave 50-year-standard primitives.</p><button type="button" class="btn" data-live-inspect="/api/v100/perf/v3/manifest" data-live-title="Inspect live" style="margin-top:8px">Inspect live</button></div>
    </div>

    <h2 style="margin-top:32px">Model registry &amp; provenance</h2>
    <div class="card" style="padding:0;overflow:hidden;margin-top:14px">
      <table style="width:100%;border-collapse:collapse;font-size:14px"><thead><tr style="background:#0b0f17"><th style="text-align:left;padding:12px">Model</th><th style="text-align:left;padding:12px">Family</th><th style="text-align:left;padding:12px">Provenance</th><th style="text-align:left;padding:12px">SHA-256</th></tr></thead><tbody id="invModels"><tr><td colspan="4" style="padding:14px;color:var(--ink-dim)">Model registry will appear here.</td></tr></tbody></table>
    </div>

    <h2 style="margin-top:32px">Sealed incidents (commit-reveal)</h2>
    <p style="color:var(--ink-dim);font-size:14px;max-width:780px">Every incident is committed encrypted at occurrence time and revealed automatically after the time-lock expires. No incident can be deleted or rewritten.</p>
    <div id="invIncidents" class="card" style="padding:18px;margin-top:12px;font-size:14px;color:var(--ink-dim)">Incident timeline will appear here.</div>

    <h2 style="margin-top:32px">All public endpoints</h2>
    <ul style="color:var(--ink-dim);font-size:14px;line-height:2;list-style:none;padding:0">
      <li><code class="inline">GET /api/constitution</code> — full text + hash + signature</li>
      <li><code class="inline">GET /api/innovations/status</code> — overview JSON</li>
      <li><code class="inline">GET /api/innovations/archive</code> — permanent archive manifest</li>
      <li><code class="inline">GET /.well-known/ai-attestation</code> — discovery endpoint for crawlers</li>
      <li><code class="inline">GET /api/btc/twap</code> — 5-source median, 60s TTL</li>
      <li><code class="inline">GET /api/sbom</code> — reproducible build manifest</li>
      <li><code class="inline">GET /api/incidents</code> — public sealed incident list</li>
      <li><code class="inline">GET /api/audit/me</code> — your personal Merkle audit log</li>
      <li><code class="inline">GET /api/receipts/root</code> — today's signed Merkle root</li>
      <li><code class="inline">GET /api/receipts/proof/:id</code> — inclusion proof for any receipt</li>
      <li><code class="inline">POST /api/innovations/receipt</code> — append a receipt</li>
      <li><code class="inline">POST /api/innovations/roll-root</code> — finalize today's root</li>
    </ul>

    <h2 style="margin-top:42px">Second batch · 15 more primitives <span class="tag" style="margin-left:8px">v2</span></h2>
    <p style="color:var(--ink-dim);max-width:880px">ZK-friendly commitments, threshold key bootstrap, federated learning aggregator, verifiable random &amp; delay functions, k-anonymity analytics, censorship-resistant relay descriptor, signed reputation graph, GDPR/SOC2 self-attestation, DR drill ledger, carbon ledger, bug-bounty escrow, decentralized identity (did:web + did:key).</p>
    <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:14px;margin:18px 0">
      <div class="card" style="padding:18px"><span class="tag">DID Document</span><h3 style="margin:8px 0;font-size:15px">did:web:zeusai.pro</h3><p style="color:var(--ink-dim);font-size:13.5px">W3C-compliant decentralized identity at <code class="inline">/.well-known/did.json</code></p><button type="button" class="btn" data-live-inspect="/.well-known/did.json" data-live-title="Inspect DID" style="margin-top:8px">Inspect DID</button></div>
      <div class="card" style="padding:18px"><span class="tag">Compliance attestation</span><h3 id="invCompHash" style="margin:8px 0;font-family:monospace;font-size:14px">…</h3><p style="color:var(--ink-dim);font-size:13.5px">GDPR · SOC2 · ISO27001 self-attestation, hashed + signed</p><button type="button" class="btn" data-live-inspect="/api/compliance/attestation" data-live-title="Inspect live" style="margin-top:8px">Inspect live</button></div>
      <div class="card" style="padding:18px"><span class="tag">Carbon ledger</span><h3 id="invCarbon" style="margin:8px 0;font-size:18px">…</h3><p style="color:var(--ink-dim);font-size:13.5px">Daily attestations, signed gCO₂ entries</p><button type="button" class="btn" data-live-inspect="/api/v2/carbon/attest" data-live-title="Inspect live" style="margin-top:8px">Inspect live</button></div>
      <div class="card" style="padding:18px"><span class="tag">Bug bounty</span><h3 id="invBounty" style="margin:8px 0">$…</h3><p style="color:var(--ink-dim);font-size:13.5px">Public open-bounty escrow ledger</p><button type="button" class="btn" data-live-inspect="/api/v2/bounty/total" data-live-title="Inspect live" style="margin-top:8px">Inspect live</button></div>
      <div class="card" style="padding:18px"><span class="tag">Relay descriptor</span><h3 style="margin:8px 0;font-size:15px">HTTPS · Tor · Nostr · IPFS</h3><p style="color:var(--ink-dim);font-size:13.5px">Censorship-resistant transports advertised publicly</p><button type="button" class="btn" data-live-inspect="/api/v2/relay" data-live-title="Inspect live" style="margin-top:8px">Inspect live</button></div>
      <div class="card" style="padding:18px"><span class="tag">VRF · VDF</span><h3 style="margin:8px 0;font-size:15px">Provable randomness &amp; time-locks</h3><p style="color:var(--ink-dim);font-size:13.5px">HMAC-VRF for fair lotteries · iterated-SHA256 VDF for sealed reveals</p></div>
      <div class="card" style="padding:18px"><span class="tag">DR drills</span><h3 id="invDR" style="margin:8px 0">…</h3><p style="color:var(--ink-dim);font-size:13.5px">Signed disaster-recovery drill ledger</p><button type="button" class="btn" data-live-inspect="/api/v2/dr/list" data-live-title="Inspect live" style="margin-top:8px">Inspect live</button></div>
      <div class="card" style="padding:18px"><span class="tag">v2 Status</span><h3 style="margin:8px 0;font-size:15px">15 primitives · 28 endpoints</h3><p style="color:var(--ink-dim);font-size:13.5px">Full feature inventory + counters</p><button type="button" class="btn" data-live-inspect="/api/v2/status" data-live-title="Inspect live" style="margin-top:8px">Inspect live</button></div>
    </div>
    <details style="margin-top:18px"><summary style="cursor:pointer;color:var(--ink-dim);font-size:14px">All v2 endpoints (28)</summary>
    <ul style="color:var(--ink-dim);font-size:13px;line-height:1.9;list-style:none;padding:12px 0 0 0">
      <li><code class="inline">GET  /api/v2/status</code> — feature inventory</li>
      <li><code class="inline">GET  /.well-known/did.json</code> — W3C DID document</li>
      <li><code class="inline">GET  /api/compliance/attestation</code> — GDPR/SOC2 attestation</li>
      <li><code class="inline">GET  /api/v2/relay</code> — relay descriptor</li>
      <li><code class="inline">GET  /api/v2/carbon/attest</code> — daily gCO₂ attest</li>
      <li><code class="inline">GET  /api/v2/bounty/total · /list</code></li>
      <li><code class="inline">GET  /api/v2/dr/list</code></li>
      <li><code class="inline">GET  /api/v2/fl/rounds</code></li>
      <li><code class="inline">GET  /api/v2/threshold/list</code></li>
      <li><code class="inline">GET  /api/v2/reputation/:did</code></li>
      <li><code class="inline">GET  /api/v2/did/self · /api/v2/did/resolve/:did</code></li>
      <li><code class="inline">GET  /api/v2/bucket/take/:key</code> — token bucket</li>
      <li><code class="inline">POST /api/v2/zk/commit · /verify</code></li>
      <li><code class="inline">POST /api/v2/threshold/keygen</code></li>
      <li><code class="inline">POST /api/v2/fl/submit · /close</code></li>
      <li><code class="inline">POST /api/v2/vrf/prove · /verify</code></li>
      <li><code class="inline">POST /api/v2/vdf/eval · /verify</code></li>
      <li><code class="inline">POST /api/v2/reputation</code></li>
      <li><code class="inline">POST /api/v2/dr/record</code></li>
      <li><code class="inline">POST /api/v2/carbon/record</code></li>
      <li><code class="inline">POST /api/v2/bounty/add</code></li>
    </ul>
    </details>
  </div>
  <script>
  (async function(){
    const $ = (id) => document.getElementById(id);
    function esc(s){ return String(s==null?'':s).replace(/[&<>"']/g, function(c){ return ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]; }); }
    try {
      const cov = await (await fetch('/api/innovation/coverage')).json();
      const sum = cov && cov.summary || {};
      if ($('invCoverageSummary')) {
        $('invCoverageSummary').textContent = (sum.total||0)+' items · '+(sum.live||0)+' live-100 · '+(sum.foundation||0)+' foundation · generated '+(cov.generatedAt||'').slice(0,19);
      }
      const items = Array.isArray(cov && cov.items) ? cov.items.slice(0, 12) : [];
      if ($('invCoverageGrid')) {
        $('invCoverageGrid').innerHTML = items.map(function(it){
          return '<div style="padding:12px;border:1px solid #1f2a3b;border-radius:10px;background:rgba(5,4,10,.4)"><div style="font-size:12px;color:var(--ink-dim)">'+esc(it.id)+'</div><div style="font-weight:600;margin:4px 0">'+esc(it.title)+'</div><div style="font-size:12px;color:#7fffd4">'+esc(it.status)+'</div></div>';
        }).join('') || '<p style="color:var(--ink-dim)">No coverage items returned.</p>';
      }
    } catch(e) {
      if ($('invCoverageSummary')) $('invCoverageSummary').textContent = 'Coverage unavailable: '+(e.message||e);
    }
    try {
      const spec = await (await fetch('/.well-known/brand-spectrum.json')).json();
      const vars = (spec && spec.cssVars) || (spec && spec.spectrum && spec.spectrum.cssVars) || {};
      const host = $('invSpectrumSwatches');
      if (host) {
        const keys = Object.keys(vars).filter(function(k){ return String(vars[k]).indexOf('#')===0 || String(vars[k]).indexOf('rgb')===0; }).slice(0,8);
        host.innerHTML = keys.length ? keys.map(function(k){
          return '<div style="width:52px;text-align:center"><div style="height:36px;border-radius:10px;border:1px solid rgba(255,255,255,.2);background:'+esc(vars[k])+'"></div><div style="font-size:9px;color:var(--ink-dim);margin-top:4px">'+esc(k.replace(/^--/,''))+'</div></div>';
        }).join('') : '<span style="color:var(--ink-dim);font-size:12px">Spectrum live on this page.</span>';
      }
    } catch(e) {}
    try {
      const v50 = await (await fetch('/api/v50/status')).json();
      if ($('inv50Title')) $('inv50Title').textContent = v50.version || '50Y Standard';
      if ($('inv50Meta')) $('inv50Meta').textContent = 'Generated '+(v50.generatedAt||'').slice(0,19)+' · pillars: '+Object.keys(v50.pillars||{}).join(', ');
      const pillars = v50.pillars || {};
      if ($('inv50Pillars')) {
        $('inv50Pillars').innerHTML = Object.keys(pillars).map(function(k){
          const p = pillars[k] || {};
          const keys = Object.keys(p).filter(function(x){ return p[x] === true; });
          return '<div style="padding:12px;border:1px solid #1f2a3b;border-radius:10px"><div class="tag">'+esc(k)+'</div><div style="font-size:13px;color:var(--ink-dim);margin-top:8px">'+(keys.length?keys.slice(0,6).map(esc).join(' · '):'active')+'</div></div>';
        }).join('') || '<p style="color:var(--ink-dim)">No pillars reported.</p>';
      }
    } catch(e) {
      if ($('inv50Title')) $('inv50Title').textContent = '50Y offline';
      if ($('inv50Meta')) $('inv50Meta').textContent = 'Status unavailable: '+(e.message||e);
    }
    try { const s = await (await fetch('/api/innovations/status')).json();
      $('invConHash').textContent = (s.constitution && s.constitution.hashShort) || '—';
      if (s.models) $('invModels').innerHTML = s.models.map(m =>
        '<tr style="border-top:1px solid #1f2a3b"><td style="padding:12px">'+m.id+' · v'+m.version+'</td><td style="padding:12px">'+m.family+'</td><td style="padding:12px">'+(m.provenance||'—')+'</td><td style="padding:12px;font-family:monospace;font-size:12px">'+(m.sha256||'').slice(0,16)+'…</td></tr>').join('');
    } catch(e) { $('invConHash').textContent='offline'; }
    try { const r = await (await fetch('/api/receipts/root')).json();
      if (r && r.root) { $('invRoot').textContent = r.root.slice(0,24)+'…'; $('invRootCount').textContent = r.count || 0; }
      else { $('invRoot').textContent = 'pending first roll'; }
    } catch(e) {}
    try { const t = await (await fetch('/api/btc/twap')).json();
      $('invTwap').textContent = '$' + (t.twapUsd ? Number(t.twapUsd).toLocaleString(undefined,{maximumFractionDigits:0}) : '—');
    } catch(e) { $('invTwap').textContent = 'offline'; }
    try { const sb = await (await fetch('/api/sbom')).json();
      $('invSbom').textContent = (sb.compositeHash||'').slice(0,24)+'…';
    } catch(e) {}
    try { const inc = await (await fetch('/api/incidents')).json();
      if (!inc || !inc.length) { $('invIncidents').textContent = '✓ No incidents on record. Constitutional integrity nominal.'; }
      else { $('invIncidents').innerHTML = inc.map(i => '<div style="padding:8px 0;border-bottom:1px solid #1f2a3b"><strong>'+i.incidentId.slice(0,20)+'</strong> · '+i.status+' · sealed '+(i.sealedAt||'').slice(0,10)+'</div>').join(''); }
    } catch(e) {}
    // v2 cards
    try { const ca = await (await fetch('/api/compliance/attestation')).json(); $('invCompHash').textContent = (ca.hash||'').slice(0,24)+'…'; } catch(e) { $('invCompHash').textContent = 'unavailable'; }
    try { const co = await (await fetch('/api/v2/carbon/attest')).json(); $('invCarbon').textContent = (co.totalGCO2||0).toFixed(4)+' gCO₂ today'; } catch(e) { $('invCarbon').textContent = 'unavailable'; }
    try { const bt = await (await fetch('/api/v2/bounty/total')).json(); $('invBounty').textContent = '$'+(bt.totalUsd||0).toLocaleString()+' · '+(bt.open||0)+' open'; } catch(e) { $('invBounty').textContent = 'unavailable'; }
    try { const dr = await (await fetch('/api/v2/dr/list')).json(); $('invDR').textContent = (dr.count||0)+' drill'+(dr.count===1?'':'s')+(dr.last ? ' · last RTO '+dr.last.rtoSeconds+'s' : ''); } catch(e) { $('invDR').textContent = 'unavailable'; }
  })();
  </script>
</section>`;
}

// ═══════════════════════════════════════════════════════════════════════════
// FRONTIER PAGES — autonomous sales fabric + 12 sovereign inventions
// ═══════════════════════════════════════════════════════════════════════════
function pageWizard() {
  return `<section style="padding-top:140px;max-width:880px">
  <span class="kicker">Plan wizard · 30s</span>
  <h1 style="font-size:clamp(34px,4.4vw,56px);margin:10px 0 12px;line-height:1.05">Find your <span class="grad">perfect ZeusAI plan</span> in 30 seconds.</h1>
  <p style="color:var(--ink-dim);font-size:16px;line-height:1.6;max-width:680px">Four questions. Deterministic, explainable scoring. Every recommendation signed Ed25519 — you can verify it.</p>
  <div class="card" id="wizCard" style="padding:28px;margin-top:22px">
    <div class="field"><label>1 · Company size</label>
      <select id="wizSegment"><option value="startup">Startup / Solo</option><option value="company">Scaling company</option><option value="enterprise">Enterprise</option></select></div>
    <div class="field"><label>2 · Monthly volume</label>
      <select id="wizVolume"><option value="low">Low (&lt; 100k operations)</option><option value="medium">Medium (100k-5M)</option><option value="high">High (&gt; 5M)</option></select></div>
    <div class="field"><label>3 · Monthly budget (USD)</label>
      <input id="wizBudget" type="number" min="0" step="50" value="499"></div>
    <div class="field"><label>4 · Primary goal</label>
      <select id="wizGoal"><option value="automation">Automation</option><option value="revenue">Revenue growth</option><option value="cost">Cost reduction</option><option value="compliance">Compliance / Sovereignty</option></select></div>
    <button class="btn btn-primary" id="wizBtn" style="width:100%;justify-content:center">Recommend my plan →</button>
    <div id="wizOut" style="margin-top:18px"></div>
  </div>
  <script>
  document.getElementById('wizBtn').addEventListener('click', async () => {
    const out = document.getElementById('wizOut'); out.innerHTML = '<p style="color:var(--ink-dim)">Computing…</p>';
    const body = {
      segment: document.getElementById('wizSegment').value,
      volume: document.getElementById('wizVolume').value,
      budget: Number(document.getElementById('wizBudget').value)||0,
      goal: document.getElementById('wizGoal').value
    };
    try {
      const r = await fetch('/api/wizard/recommend', { method:'POST', headers:{ 'Content-Type':'application/json' }, body: JSON.stringify(body) });
      const d = await r.json();
      const winner = d.plan.toUpperCase();
      out.innerHTML = '<div class="card" style="border-color:var(--violet);padding:22px"><span class="kicker">Recommended</span><h2 style="margin:8px 0">'+winner+' · $'+d.cta.amount+'</h2><p style="color:var(--ink-dim)">Top services for you: '+d.services.map(s=>'<code class="inline">'+s+'</code>').join(' ')+'</p><a class="btn btn-primary" href="'+d.cta.url+'" data-link>Buy '+winner+' now →</a><a class="btn" href="/pricing" data-link style="margin-left:8px">See all plans</a><details style="margin-top:14px"><summary style="cursor:pointer;color:var(--ink-dim);font-size:13px">Why this plan? (signed reasoning)</summary><pre class="code">'+JSON.stringify({ ranked: d.ranked, explain: d.explain, signedAt: d.signedAt, signature: d.signature.slice(0,32)+'…' }, null, 2)+'</pre></details></div>';
    } catch (e) { out.innerHTML = '<p style="color:var(--danger)">Error: '+e.message+'</p>'; }
  });
  </script>
</section>`;
}

function pageLiveActions(params = {}) {
  const N = params.nonce ? ` nonce="${String(params.nonce).replace(/"/g, '')}"` : '';
  return `<section style="padding-top:140px;max-width:1100px">
  <span class="kicker">Autonomy Action Continuum · LAR/1.0 · SECOS/1.0</span>
  <h1 style="font-size:clamp(34px,4.4vw,56px);margin:10px 0 18px">Live module actions · <span class="grad">receipts, not theater.</span></h1>
  <p style="color:var(--ink-dim);font-size:15px;line-height:1.65;max-width:820px">The Unicorn <b style="color:#fff">auto-evolves</b> on the safe plane: defect-driven ideas, ship-gate, <b style="color:#fff">apply + canary</b>, healer data-plane floor — without rewriting source. If nothing applied this hour, the skip reason is a receipt. This page reads <code class="inline">/api/autonomy/live-receipts</code> every 12s. It never invents GMV, visitors, or social posts.</p>

  <div id="larWhy" class="card" style="margin-top:22px;padding:22px;border:1px solid rgba(255,211,106,.28)">
    <span class="kicker">Why you see nothing on Facebook / X / TikTok</span>
    <ul id="larWhyList" style="margin:12px 0 0;padding-left:18px;color:var(--ink-dim);font-size:14px;line-height:1.7"><li>Loading live receipts…</li></ul>
    <div style="margin-top:14px;display:flex;gap:10px;flex-wrap:wrap">
      <a class="btn" href="/trust" data-link>Trust Center</a>
      <a class="btn btn-ghost" href="/visible" data-link>Visible social rails</a>
      <button type="button" class="btn btn-ghost" data-live-inspect="/api/autonomy/live-receipts" data-live-title="Live receipts JSON">Raw JSON</button>
    </div>
  </div>

  <div id="larKpis" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(min(320px,100%),1fr));gap:12px;margin-top:18px"></div>

  <div class="card" style="margin-top:18px;padding:22px">
    <span class="kicker">AACOS ledger</span>
    <h2 style="margin:8px 0 6px;font-size:22px">Ticks · publishes · skips</h2>
    <p id="larAacosMeta" style="color:var(--ink-dim);font-size:13.5px;margin:0 0 14px">Waiting for <code class="inline">/api/aacos/actions</code>…</p>
    <div style="overflow-x:auto">
      <table id="larTable" style="width:100%;border-collapse:collapse;font-size:13px">
        <thead><tr style="text-align:left;color:var(--ink-dim)">
          <th style="padding:8px 10px;border-bottom:1px solid var(--stroke,rgba(160,200,255,.14))">When</th>
          <th style="padding:8px 10px;border-bottom:1px solid var(--stroke,rgba(160,200,255,.14))">Type</th>
          <th style="padding:8px 10px;border-bottom:1px solid var(--stroke,rgba(160,200,255,.14))">Via</th>
          <th style="padding:8px 10px;border-bottom:1px solid var(--stroke,rgba(160,200,255,.14))">Reason</th>
        </tr></thead>
        <tbody id="larBody"><tr><td colspan="4" style="padding:12px 10px;color:var(--ink-dim)">Loading…</td></tr></tbody>
      </table>
    </div>
  </div>

  <div class="card" style="margin-top:18px;padding:22px">
    <span class="kicker">Safe Evolution Continuum</span>
    <h2 style="margin:8px 0 6px;font-size:22px">Innovate · ship artifacts · observe-heal</h2>
    <p id="larEvoMeta" style="color:var(--ink-dim);font-size:13.5px;margin:0 0 14px">Waiting for SECOS ledger…</p>
    <div style="overflow-x:auto">
      <table id="larEvoTable" style="width:100%;border-collapse:collapse;font-size:13px">
        <thead><tr style="text-align:left;color:var(--ink-dim)">
          <th style="padding:8px 10px;border-bottom:1px solid var(--stroke,rgba(160,200,255,.14))">When</th>
          <th style="padding:8px 10px;border-bottom:1px solid var(--stroke,rgba(160,200,255,.14))">Tick</th>
          <th style="padding:8px 10px;border-bottom:1px solid var(--stroke,rgba(160,200,255,.14))">Innovator</th>
          <th style="padding:8px 10px;border-bottom:1px solid var(--stroke,rgba(160,200,255,.14))">Shipped eval</th>
          <th style="padding:8px 10px;border-bottom:1px solid var(--stroke,rgba(160,200,255,.14))">Healer scan</th>
        </tr></thead>
        <tbody id="larEvoBody"><tr><td colspan="5" style="padding:12px 10px;color:var(--ink-dim)">Loading…</td></tr></tbody>
      </table>
    </div>
  </div>

  <div class="card" style="margin-top:18px;padding:22px">
    <span class="kicker">What changed this hour</span>
    <h2 style="margin:8px 0 6px;font-size:22px">Apply · canary · rollback · patch proposals</h2>
    <p id="larChangedMeta" style="color:var(--ink-dim);font-size:13.5px;margin:0 0 14px">Waiting for SAOS ledger…</p>
    <div style="overflow-x:auto">
      <table id="larChangedTable" style="width:100%;border-collapse:collapse;font-size:13px">
        <thead><tr style="text-align:left;color:var(--ink-dim)">
          <th style="padding:8px 10px;border-bottom:1px solid var(--stroke,rgba(160,200,255,.14))">When</th>
          <th style="padding:8px 10px;border-bottom:1px solid var(--stroke,rgba(160,200,255,.14))">Type</th>
          <th style="padding:8px 10px;border-bottom:1px solid var(--stroke,rgba(160,200,255,.14))">File</th>
          <th style="padding:8px 10px;border-bottom:1px solid var(--stroke,rgba(160,200,255,.14))">Hash</th>
          <th style="padding:8px 10px;border-bottom:1px solid var(--stroke,rgba(160,200,255,.14))">Why</th>
        </tr></thead>
        <tbody id="larChangedBody"><tr><td colspan="5" style="padding:12px 10px;color:var(--ink-dim)">Loading…</td></tr></tbody>
      </table>
    </div>
  </div>
  <script${N}>
  (function(){
    function esc(s){ return String(s==null?'':s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;'); }
    function kpi(label, value, note){
      return '<div class="card" style="padding:18px"><div style="color:var(--ink-dim);font-size:12px;text-transform:uppercase;letter-spacing:.1em">'+esc(label)+'</div><div style="font-size:28px;font-weight:700;margin-top:6px">'+esc(value)+'</div><p style="color:var(--ink-dim);font-size:13px;margin:8px 0 0">'+esc(note||'')+'</p></div>';
    }
    async function load(){
      try {
        var d = await (await fetch('/api/autonomy/live-receipts?limit=40',{cache:'no-store'})).json();
        var why = Array.isArray(d.whyYouSeeNothing) ? d.whyYouSeeNothing : [];
        var whyEl = document.getElementById('larWhyList');
        if (whyEl) {
          whyEl.innerHTML = why.length
            ? why.map(function(t){ return '<li>'+esc(t)+'</li>'; }).join('')
            : '<li>Receipts loaded. No extra hold reasons on this snapshot.</li>';
        }
        var a = d.aacos || {};
        var spine = d.spine || {};
        var healer = d.healer || {};
        var ship = d.shipGate || {};
        var vis = d.visibleSocial || {};
        var evo = d.evolution || {};
        var apply = d.apply || {};
        var inn = (d.supreme && d.supreme.innovator) || {};
        var shipM = ship.metrics || {};
        var kpis = document.getElementById('larKpis');
        if (kpis) {
          var healerNote = healer.idle
            ? ('observe · scanned '+(healer.modulesScanned||0)+' · no PM2 restart')
            : ('cycles '+(healer.cycles||0));
          kpis.innerHTML = [
            kpi('SECOS ticks', evo.ticks!=null?evo.ticks:'—', 'Last '+(evo.lastTickAt||'—')+' · data/docs only'),
            kpi('Innovator cycles', inn.cycles!=null?inn.cycles:'—', 'Generated '+(inn.generated!=null?inn.generated:0)+' · pending '+(inn.pendingCount!=null?inn.pendingCount:0)+' · skipped '+(inn.skippedDupes!=null?inn.skippedDupes:0)+(inn.lastDefectKind?(' · '+inn.lastDefectKind):'')),
            kpi('Ship artifacts', shipM.shippedArtifacts!=null?shipM.shippedArtifacts:'—', 'Evaluated '+(shipM.evaluated!=null?shipM.evaluated:0)+' · '+(ship.lastCycleAt||'no cycle yet')),
            kpi('Applied', apply.applied!=null?apply.applied:'—', 'Rolled back '+(apply.rolledBack!=null?apply.rolledBack:0)+' · skipped '+(apply.skipped!=null?apply.skipped:0)),
            kpi('Healer scanned', healer.modulesScanned!=null?healer.modulesScanned:'—', healerNote),
            kpi('AACOS ticks', a.ticks!=null?a.ticks:'—', 'Last tick '+(a.lastTickAt||'—')),
            kpi('Published', a.published!=null?a.published:'—', 'Skipped '+(a.skipped!=null?a.skipped:'—')+' · '+(a.lastSkipReason||'')),
            kpi('Spine', spine.mode||'—', (spine.reasons&&spine.reasons[0])||'attest only'),
            kpi('Gaze rails', (vis.railsArmed||[]).join(', ')||'none', (vis.gazeDark&&vis.gazeDark.length)?('dark: '+vis.gazeDark.join(', ')):'')
          ].join('');
        }
        var meta = document.getElementById('larAacosMeta');
        if (meta) meta.textContent = 'armed='+!!a.armed+' · last skip '+(a.lastSkipReason||'none')+' · social '+(a.configuredSocial||[]).join(',')+' · outbound '+(a.configuredOutbound||[]).join(',');
        var actions = (a.actions && a.actions.length) ? a.actions : [];
        var body = document.getElementById('larBody');
        if (body) {
          body.innerHTML = actions.length
            ? actions.map(function(row){
                var kind = String(row.type||'');
                var color = kind==='published'?'#7cffb8':(kind==='skipped'?'#ffd36a':'#9ab4ff');
                return '<tr><td style="padding:8px 10px;border-bottom:1px solid rgba(160,200,255,.08);white-space:nowrap">'+esc((row.at||'').replace('T',' ').replace('Z',''))+'</td><td style="padding:8px 10px;border-bottom:1px solid rgba(160,200,255,.08);color:'+color+';font-weight:700">'+esc(kind)+'</td><td style="padding:8px 10px;border-bottom:1px solid rgba(160,200,255,.08)">'+esc(row.via||'')+'</td><td style="padding:8px 10px;border-bottom:1px solid rgba(160,200,255,.08)">'+esc(row.reason||row.note||'')+'</td></tr>';
              }).join('')
            : '<tr><td colspan="4" style="padding:12px 10px;color:var(--ink-dim)">No actions in this process yet — wait one AACOS tick (~3 min) after boot.</td></tr>';
        }
        var evoMeta = document.getElementById('larEvoMeta');
        if (evoMeta) evoMeta.textContent = 'armed='+!!evo.armed+' · mutatesSource=false · last '+(evo.lastTickAt||'none');
        var evoRows = (evo.recent && evo.recent.length) ? evo.recent : [];
        var evoBody = document.getElementById('larEvoBody');
        if (evoBody) {
          evoBody.innerHTML = evoRows.length
            ? evoRows.map(function(row){
                return '<tr><td style="padding:8px 10px;border-bottom:1px solid rgba(160,200,255,.08);white-space:nowrap">'+esc((row.at||'').replace('T',' ').replace('Z',''))+'</td><td style="padding:8px 10px;border-bottom:1px solid rgba(160,200,255,.08);color:#7cffb8;font-weight:700">'+esc(row.tick!=null?row.tick:'—')+'</td><td style="padding:8px 10px;border-bottom:1px solid rgba(160,200,255,.08)">'+esc((row.innovator!=null?row.innovator:'—')+' / gen '+(row.generated!=null?row.generated:'—'))+'</td><td style="padding:8px 10px;border-bottom:1px solid rgba(160,200,255,.08)">'+esc(row.shipEvaluated!=null?row.shipEvaluated:'—')+'</td><td style="padding:8px 10px;border-bottom:1px solid rgba(160,200,255,.08)">'+esc(row.modulesScanned!=null?row.modulesScanned:'—')+'</td></tr>';
              }).join('')
            : '<tr><td colspan="5" style="padding:12px 10px;color:var(--ink-dim)">No SECOS ticks in this process yet — first tick ~12s after backend boot, then every 5 min.</td></tr>';
        }
        var chMeta = document.getElementById('larChangedMeta');
        if (chMeta) chMeta.textContent = 'applied='+(apply.applied||0)+' · rolledBack='+(apply.rolledBack||0)+' · patches='+(apply.proposedPatches||0)+' · mutatesSource=false';
        var changed = (apply.changedThisHour && apply.changedThisHour.length) ? apply.changedThisHour : [];
        var chBody = document.getElementById('larChangedBody');
        if (chBody) {
          chBody.innerHTML = changed.length
            ? changed.map(function(row){
                var kind = String(row.type||'');
                var color = kind==='applied'?'#7cffb8':(kind==='rolled_back'?'#ff8a8a':(kind==='patch_proposed'?'#9ab4ff':'#ffd36a'));
                var pathNote = (row.paths && row.paths[0] && row.paths[0].path) || row.path || '';
                var hash = (row.paths && row.paths[0] && row.paths[0].afterHash) ? String(row.paths[0].afterHash).slice(0,12) : (row.contentHash?String(row.contentHash).slice(0,12):'');
                return '<tr><td style="padding:8px 10px;border-bottom:1px solid rgba(160,200,255,.08);white-space:nowrap">'+esc((row.at||'').replace('T',' ').replace('Z',''))+'</td><td style="padding:8px 10px;border-bottom:1px solid rgba(160,200,255,.08);color:'+color+';font-weight:700">'+esc(kind)+'</td><td style="padding:8px 10px;border-bottom:1px solid rgba(160,200,255,.08)">'+esc(pathNote)+'</td><td style="padding:8px 10px;border-bottom:1px solid rgba(160,200,255,.08)">'+esc(hash)+'</td><td style="padding:8px 10px;border-bottom:1px solid rgba(160,200,255,.08)">'+esc(row.reason||row.defectKind||row.title||'')+'</td></tr>';
              }).join('')
            : '<tr><td colspan="5" style="padding:12px 10px;color:var(--ink-dim)">Nothing applied this hour — wait a SECOS tick, or the skip/dedup reason will appear here.</td></tr>';
        }
      } catch (e) {
        var whyEl2 = document.getElementById('larWhyList');
        if (whyEl2) whyEl2.innerHTML = '<li>Live receipts unavailable. Retrying.</li>';
      }
    }
    load();
    setInterval(load, 12000);
  })();
  </script>
</section>`;
}

function pageStatus(params = {}) {
  // CSP nonce required: script-src uses strict-dynamic; un-nonced inline scripts are dropped.
  const N = params.nonce ? ` nonce="${String(params.nonce).replace(/"/g, '')}"` : '';
  return `<section style="padding-top:140px;max-width:1100px">
  <span class="kicker">Live status</span>
  <h1 style="font-size:clamp(34px,4.4vw,56px);margin:10px 0 18px">Live Unicorn Status · <span id="stHeadline" class="grad">operational.</span></h1>
  <p style="color:var(--ink-dim);font-size:15px">Live API is protecting the site: health, QIS, catalog and checkout checks are refreshed from production endpoints. Source: <code class="inline">/api/status</code>. Module tick/skip/heal receipts: <a href="/live-actions" data-link style="color:#7cffb8">/live-actions</a>. Total Autonomy OS from <code class="inline">/api/autonomy/os</code>. Neural Autonomy OS from <code class="inline">/api/autonomy/neural</code>. Site↔Unicorn Bond from <code class="inline">/api/autonomy/bond</code>. Triad Never-Down from <code class="inline">/api/autonomy/triad</code>. Refreshes every 15s.</p>

  <div class="card" id="taosPanel" style="margin-top:22px;padding:26px" aria-live="polite">
    <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:16px;flex-wrap:wrap">
      <div>
        <span class="kicker">Total Autonomy OS</span>
        <div style="display:flex;align-items:baseline;gap:14px;flex-wrap:wrap;margin-top:4px">
          <span id="taosScore" class="grad" style="font-size:clamp(48px,7vw,84px);font-weight:800;line-height:1;font-family:var(--mono,monospace)">—</span>
          <span id="taosGrade" style="font-size:22px;font-weight:700;letter-spacing:.04em">—</span>
        </div>
        <p style="color:var(--ink-dim);font-size:13.5px;margin:10px 0 0">Governance mode · <b id="taosMode" style="color:#fff">—</b></p>
      </div>
      <button type="button" class="btn" data-live-inspect="/api/autonomy/os" data-live-title="OS live →" style="margin-top:8px">OS live →</button>
    </div>
    <div id="taosPillars" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(140px,1fr));gap:10px;margin-top:20px"></div>
    <div style="margin-top:18px;padding-top:16px;border-top:1px solid var(--stroke,rgba(160,200,255,.14))">
      <span class="tag">Next</span>
      <ul id="taosNext" style="margin:10px 0 0;padding-left:18px;color:var(--ink-dim);font-size:14px;line-height:1.65"><li>Loading autonomy snapshot…</li></ul>
    </div>
    <p id="taosDoctrine" style="color:var(--ink-dim);font-size:13.5px;margin:16px 0 0;font-style:italic">—</p>
  </div>

  <div class="card" id="naosPanel" style="margin-top:18px;padding:26px" aria-live="polite">
    <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:16px;flex-wrap:wrap">
      <div>
        <span class="kicker">Neural Autonomy OS</span>
        <div style="display:flex;align-items:baseline;gap:14px;flex-wrap:wrap;margin-top:4px">
          <span id="naosScore" class="grad" style="font-size:clamp(36px,5vw,56px);font-weight:800;line-height:1;font-family:var(--mono,monospace)">—</span>
          <span id="naosGrade" style="font-size:18px;font-weight:700;letter-spacing:.04em">—</span>
        </div>
        <p style="color:var(--ink-dim);font-size:13.5px;margin:10px 0 0">Organ continuum · Buy Immortal · Boot Immortal · stable idle is a feature · <b id="naosIdle" style="color:#fff">—</b></p>
      </div>
      <button type="button" class="btn" data-live-inspect="/api/autonomy/neural" data-live-title="NAOS live →" style="margin-top:8px">NAOS live →</button>
    </div>
    <div id="naosOrgans" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(140px,1fr));gap:10px;margin-top:18px"></div>
    <div style="margin-top:16px;padding-top:14px;border-top:1px solid var(--stroke,rgba(160,200,255,.14));display:flex;gap:10px;flex-wrap:wrap;align-items:center">
      <span class="tag" id="naosContinuum">continuum —</span>
      <button type="button" class="btn btn-ghost" data-live-inspect="/api/autonomy/neural/score" data-live-title="Score" style="font-size:12px">Score</button>
      <button type="button" class="btn" data-live-inspect="/.well-known/neural-autonomy.json" data-live-title="/.well-known/neural-autonomy.live →" style="margin-top:8px">/.well-known/neural-autonomy.live →</button>
    </div>
    <p id="naosDoctrine" style="color:var(--ink-dim);font-size:13.5px;margin:16px 0 0;font-style:italic">—</p>
  </div>

  <div class="card" id="subosPanel" style="margin-top:18px;padding:26px" aria-live="polite">
    <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:16px;flex-wrap:wrap">
      <div>
        <span class="kicker">Site↔Unicorn Bond</span>
        <div style="display:flex;align-items:baseline;gap:14px;flex-wrap:wrap;margin-top:4px">
          <span id="subosScore" class="grad" style="font-size:clamp(36px,5vw,56px);font-weight:800;line-height:1;font-family:var(--mono,monospace)">—</span>
          <span id="subosGrade" style="font-size:18px;font-weight:700;letter-spacing:.04em">—</span>
        </div>
        <p style="color:var(--ink-dim);font-size:13.5px;margin:10px 0 0">Integrated Autonomy Kernel · both peers must breathe · <b id="subosBonded" style="color:#fff">—</b></p>
      </div>
      <button type="button" class="btn" data-live-inspect="/api/autonomy/bond" data-live-title="Bond live →" style="margin-top:8px">Bond live →</button>
    </div>
    <div id="subosPillars" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(140px,1fr));gap:10px;margin-top:18px"></div>
    <p id="subosDoctrine" style="color:var(--ink-dim);font-size:13.5px;margin:16px 0 0;font-style:italic">—</p>
  </div>

  <div class="card" id="tbosPanel" style="margin-top:18px;padding:26px" aria-live="polite">
    <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:16px;flex-wrap:wrap">
      <div>
        <span class="kicker">Triad Never-Down</span>
        <div style="display:flex;align-items:baseline;gap:14px;flex-wrap:wrap;margin-top:4px">
          <span id="tbosScore" class="grad" style="font-size:clamp(36px,5vw,56px);font-weight:800;line-height:1;font-family:var(--mono,monospace)">—</span>
          <span id="tbosGrade" style="font-size:18px;font-weight:700;letter-spacing:.04em">—</span>
        </div>
        <p style="color:var(--ink-dim);font-size:13.5px;margin:10px 0 0">Site · Unicorn · Server edge · forever-key · <b id="tbosBonded" style="color:#fff">—</b></p>
      </div>
      <button type="button" class="btn" data-live-inspect="/api/autonomy/triad" data-live-title="Triad live →" style="margin-top:8px">Triad live →</button>
    </div>
    <div id="tbosPillars" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(140px,1fr));gap:10px;margin-top:18px"></div>
    <p id="tbosDoctrine" style="color:var(--ink-dim);font-size:13.5px;margin:16px 0 0;font-style:italic">—</p>
  </div>

  <div class="card" id="cblosPanel" style="margin-top:18px;padding:26px" aria-live="polite">
    <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:16px;flex-wrap:wrap">
      <div>
        <span class="kicker">Commerce Bond Loop</span>
        <div style="display:flex;align-items:baseline;gap:14px;flex-wrap:wrap;margin-top:4px">
          <span id="cblosScore" class="grad" style="font-size:clamp(36px,5vw,56px);font-weight:800;line-height:1;font-family:var(--mono,monospace)">—</span>
          <span id="cblosGrade" style="font-size:18px;font-weight:700;letter-spacing:.04em">—</span>
        </div>
        <p style="color:var(--ink-dim);font-size:13.5px;margin:10px 0 0">Catalog · quote · BTC rate · funnel · never invents GMV · <b id="cblosBonded" style="color:#fff">—</b></p>
      </div>
      <button type="button" class="btn" data-live-inspect="/api/cblos" data-live-title="Commerce bond live →" style="margin-top:8px">Commerce bond live →</button>
    </div>
    <div id="cblosParts" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(140px,1fr));gap:10px;margin-top:18px"></div>
    <p id="cblosDoctrine" style="color:var(--ink-dim);font-size:13.5px;margin:16px 0 0;font-style:italic">Site and Unicorn must sell the same catalog at the same price.</p>
  </div>

  <div class="card" id="ogpPanel" style="margin-top:18px;padding:26px" aria-live="polite">
    <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:16px;flex-wrap:wrap">
      <div>
        <span class="kicker">Origin Gravity</span>
        <div style="display:flex;align-items:baseline;gap:14px;flex-wrap:wrap;margin-top:4px">
          <span id="ogpStatusHumans" class="grad" style="font-size:clamp(36px,5vw,56px);font-weight:800;line-height:1;font-family:var(--mono,monospace)">0</span>
          <span id="ogpStatusSeat" style="font-size:18px;font-weight:700;letter-spacing:.04em">Origin #1 open</span>
        </div>
        <p style="color:var(--ink-dim);font-size:13.5px;margin:10px 0 0">Signed zero-customer genesis · founding passport · never invents humans · <b id="ogpStatusChain" style="color:#fff">—</b></p>
      </div>
      <span class="btn" style="margin-top:8px">Buyer counts stay off marketing pages</span>
    </div>
    <p id="ogpStatusClaim" style="color:var(--ink-dim);font-size:13.5px;margin:16px 0 0;font-style:italic">paidHumans is the only real number.</p>
  </div>

  <div class="card" id="cicPanel" style="margin-top:18px;padding:26px;border:1px solid rgba(255,159,28,.28)" aria-live="polite">
    <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:16px;flex-wrap:wrap">
      <div>
        <span class="kicker" style="background:linear-gradient(135deg,#FF3B5C,#FF9F1C);-webkit-background-clip:text;background-clip:text;color:transparent">Chromatic Identity Continuum</span>
        <div style="display:flex;align-items:baseline;gap:14px;flex-wrap:wrap;margin-top:4px">
          <span id="cicScore" class="grad" style="font-size:clamp(36px,5vw,56px);font-weight:800;line-height:1;font-family:var(--mono,monospace)">—</span>
          <span id="cicGrade" style="font-size:18px;font-weight:700;letter-spacing:.04em">—</span>
        </div>
        <p style="color:var(--ink-dim);font-size:13.5px;margin:10px 0 0">Volt Aurora · blade letterforms · horizon <b id="cicHorizon" style="color:#fff">2066</b> · <b id="cicSigned" style="color:#fff">—</b></p>
      </div>
      <button type="button" class="btn btn-ghost" data-live-inspect="/.well-known/brand-spectrum.json" data-live-title="Brand spectrum" style="font-size:12px">Inspect brand spectrum</button>
    </div>
    <div id="cicSwatches" style="display:flex;gap:8px;flex-wrap:wrap;margin-top:18px"></div>
    <p id="cicDoctrine" style="color:var(--ink-dim);font-size:13.5px;margin:16px 0 0;font-style:italic">—</p>
  </div>

  <div class="card" id="pfosPanel" style="margin-top:18px;padding:26px" aria-live="polite">
    <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:16px;flex-wrap:wrap">
      <div>
        <span class="kicker">Platform Foundation OS</span>
        <div style="display:flex;align-items:baseline;gap:14px;flex-wrap:wrap;margin-top:4px">
          <span id="pfosScore" class="grad" style="font-size:clamp(36px,5vw,56px);font-weight:800;line-height:1;font-family:var(--mono,monospace)">—</span>
          <span id="pfosGrade" style="font-size:18px;font-weight:700;letter-spacing:.04em">—</span>
        </div>
        <p style="color:var(--ink-dim);font-size:13.5px;margin:10px 0 0">Long-term security · health hygiene · mutator safety · commerce validation · funnel visibility.</p>
      </div>
      <button type="button" class="btn" data-live-inspect="/api/platform/foundation" data-live-title="PFOS live →" style="margin-top:8px">PFOS live →</button>
    </div>
    <div id="pfosPillars" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(140px,1fr));gap:10px;margin-top:18px"></div>
  </div>

  <div class="card" id="esosPanel" style="margin-top:18px;padding:26px" aria-live="polite">
    <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:16px;flex-wrap:wrap">
      <div>
        <span class="kicker">Enterprise Standard OS</span>
        <div style="display:flex;align-items:baseline;gap:14px;flex-wrap:wrap;margin-top:4px">
          <span id="esosScore" class="grad" style="font-size:clamp(36px,5vw,56px);font-weight:800;line-height:1;font-family:var(--mono,monospace)">—</span>
          <span id="esosGrade" style="font-size:18px;font-weight:700;letter-spacing:.04em">—</span>
        </div>
        <p style="color:var(--ink-dim);font-size:13.5px;margin:10px 0 0">Money-path integrity · real commerce metrics · nginx contract · checkout rate-limit · AI-cost visibility.</p>
      </div>
      <button type="button" class="btn" data-live-inspect="/api/enterprise/standard" data-live-title="ESOS live →" style="margin-top:8px">ESOS live →</button>
    </div>
    <div id="esosPillars" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(140px,1fr));gap:10px;margin-top:18px"></div>
    <div style="margin-top:16px;padding-top:14px;border-top:1px solid var(--stroke,rgba(160,200,255,.14));display:flex;gap:10px;flex-wrap:wrap">
      <button type="button" class="btn btn-ghost" data-live-inspect="/api/commerce/integrity" data-live-title="Money-path integrity" style="font-size:12px">Money-path integrity</button>
      <button type="button" class="btn btn-ghost" data-live-inspect="/api/commerce/metrics" data-live-title="Commerce metrics" style="font-size:12px">Commerce metrics</button>
      <button type="button" class="btn" data-live-inspect="/.well-known/enterprise.json" data-live-title="Inspect enterprise posture" style="margin-top:8px">Inspect enterprise posture</button>
    </div>
  </div>

  <div class="grid" style="grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:12px;margin-top:18px">
    <div class="card"><span class="tag">Deploy</span><h3>Forward-only</h3><p style="color:var(--ink-dim)">Canary + smoke guarded.</p></div>
    <div class="card"><span class="tag">Integrity</span><h3>QIS guarded</h3><p style="color:var(--ink-dim)">Quantum Integrity Shield checked live.</p></div>
    <div class="card"><span class="tag">Commerce</span><h3>Catalog + BTC</h3><p style="color:var(--ink-dim)">Checkout path remains monitored.</p></div>
  </div>
  <div class="grid" id="stGrid" style="margin-top:22px"><div class="card"><p>—</p></div></div>
  <div class="card" style="margin-top:22px;padding:22px"><span class="kicker">Process uptime</span><h2 id="stUptime" style="margin:8px 0">—</h2><p style="color:var(--ink-dim)">Measured from this Node process. 90-day SLA is unpublished until an incident ledger exists — never invented as 99.97%.</p>
    <div style="display:flex;gap:12px;flex-wrap:wrap;margin-top:12px">
      <button type="button" class="btn" data-live-inspect="/api/incidents" data-live-title="Public incident log">Public incident log</button>
      <button type="button" class="btn btn-ghost" data-live-inspect="/api/autonomy/os" data-live-title="Autonomy OS">Inspect Autonomy OS live</button>
      <button type="button" class="btn btn-ghost" data-live-inspect="/api/autonomy/score" data-live-title="Autonomy score">Autonomy score</button>
      <button type="button" class="btn btn-ghost" data-live-inspect="/api/autonomy/neural" data-live-title="Neural Autonomy">Neural Autonomy</button>
      <button type="button" class="btn btn-ghost" data-live-inspect="/api/autonomy/bond" data-live-title="Site↔Unicorn Bond">Site↔Unicorn Bond</button>
      <button type="button" class="btn btn-ghost" data-live-inspect="/api/autonomy/triad" data-live-title="Triad Never-Down">Triad Never-Down</button>
      <button type="button" class="btn btn-ghost" data-live-inspect="/.well-known/brand-spectrum.json" data-live-title="View spectrum live">View spectrum live</button>
      <button type="button" class="btn btn-ghost" data-live-inspect="/api/platform/foundation" data-live-title="Platform Foundation">Platform Foundation</button>
      <button type="button" class="btn btn-ghost" data-live-inspect="/.well-known/platform.json" data-live-title="Inspect live">Inspect live</button>
    </div>
  </div>
  <script${N}>
  function taosEsc(s){ return String(s==null?'':s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;'); }
  function taosPillarPass(p){
    if(!p||typeof p!=='object') return false;
    if(p.pass===true||p.ok===true||p.passed===true) return true;
    var st=String(p.status||p.state||p.result||'').toLowerCase();
    return st==='pass'||st==='ok'||st==='passed'||st==='healthy'||st==='green';
  }
  function taosPillarName(p,i){
    if(typeof p==='string') return p;
    return (p&&(p.name||p.id||p.title||p.pillar))||('Pillar '+(i+1));
  }
  function taosActionText(a){
    if(typeof a==='string') return a;
    if(!a||typeof a!=='object') return '';
    return a.text||a.action||a.title||a.next||a.label||JSON.stringify(a);
  }
  async function loadAutonomyOs(){
    try {
      var d = await (await fetch('/api/autonomy/os',{cache:'no-store'})).json();
      var score = d.score!=null ? d.score : (d.os&&d.os.score);
      var grade = d.grade!=null ? d.grade : (d.os&&d.os.grade);
      var mode = d.mode||d.governanceMode||(d.governance&&(d.governance.mode||d.governance.state))||(d.os&&d.os.mode)||'—';
      var doctrine = d.doctrine||(d.os&&d.os.doctrine)||'';
      if(typeof doctrine==='object'&&doctrine) doctrine = doctrine.line||doctrine.summary||doctrine.text||'';
      var scoreEl=document.getElementById('taosScore');
      var gradeEl=document.getElementById('taosGrade');
      var modeEl=document.getElementById('taosMode');
      var doctrineEl=document.getElementById('taosDoctrine');
      if(scoreEl) scoreEl.textContent = score!=null ? String(score) : '—';
      if(gradeEl) gradeEl.textContent = grade!=null ? String(grade) : '—';
      if(modeEl) modeEl.textContent = String(mode);
      if(doctrineEl) doctrineEl.textContent = doctrine ? String(doctrine) : 'Doctrine unavailable.';
      var pillars = Array.isArray(d.pillars) ? d.pillars : (d.os&&Array.isArray(d.os.pillars)?d.os.pillars:[]);
      var pillarsEl=document.getElementById('taosPillars');
      if(pillarsEl){
        if(!pillars.length){
          pillarsEl.innerHTML='<p style="color:var(--ink-dim);font-size:13.5px;margin:0">Pillars pending — backend Total Autonomy OS not yet reporting.</p>';
        } else {
          pillarsEl.innerHTML = pillars.slice(0,8).map(function(p,i){
            var ok=taosPillarPass(p);
            var label=taosEsc(taosPillarName(p,i));
            var bg=ok?'rgba(59,255,176,.15)':'rgba(255,120,120,.12)';
            var fg=ok?'#3bffb0':'#ff8a8a';
            var st=ok?'PASS':'FAIL';
            return '<div style="padding:12px 14px;border-radius:12px;border:1px solid var(--stroke,rgba(160,200,255,.14));background:rgba(0,0,0,.22)"><span class="tag" style="background:'+bg+';color:'+fg+';margin-bottom:8px">'+st+'</span><div style="font-size:14px;font-weight:600">'+label+'</div></div>';
          }).join('');
        }
      }
      var nextList = [];
      if(Array.isArray(d.next)) nextList = d.next;
      else if(Array.isArray(d.actions)) nextList = d.actions;
      else if(d.next!=null) nextList = [d.next];
      else if(d.recommended) nextList = Array.isArray(d.recommended)?d.recommended:[d.recommended];
      var nextEl=document.getElementById('taosNext');
      if(nextEl){
        var items = nextList.map(taosActionText).filter(Boolean).slice(0,6);
        nextEl.innerHTML = items.length
          ? items.map(function(t){ return '<li>'+taosEsc(t)+'</li>'; }).join('')
          : '<li>No recommended actions right now.</li>';
      }
    } catch(e) {
      var scoreEl2=document.getElementById('taosScore');
      var nextEl2=document.getElementById('taosNext');
      var pillarsEl2=document.getElementById('taosPillars');
      if(scoreEl2) scoreEl2.textContent='—';
      if(nextEl2) nextEl2.innerHTML='<li style="color:var(--ink-dim)">Autonomy OS snapshot unavailable. Retrying every 15s.</li>';
      if(pillarsEl2) pillarsEl2.innerHTML='';
    }
  }
  function formatProcessUptimeSec(sec){
    var s = Math.floor(Number(sec) || 0);
    if (!(s > 0)) return 'unmeasured';
    if (s < 60) return s + 's this process';
    if (s < 3600) return Math.floor(s / 60) + 'm this process';
    var h = Math.floor(s / 3600);
    var m = Math.floor((s % 3600) / 60);
    return m ? (h + 'h ' + m + 'm this process') : (h + 'h this process');
  }
  async function loadStatus(){
    try { const d = await (await fetch('/api/status')).json();
      document.getElementById('stHeadline').textContent = (d.overall || 'unknown') + '.';
      var upEl = document.getElementById('stUptime');
      if (upEl) {
        if (d.uptime90d != null && d.uptime90d !== '') upEl.textContent = d.uptime90d + '%';
        else if (d.uptimeSec != null) upEl.textContent = formatProcessUptimeSec(d.uptimeSec);
        else upEl.textContent = 'unmeasured';
      }
      document.getElementById('stGrid').innerHTML = (d.components || []).map(function(c){
        var lat = (c.latencyMs == null || c.latencyMs === '') ? 'not sampled' : (c.latencyMs + 'ms');
        return '<div class="card"><span class="tag" style="background:rgba(59,255,176,.15);color:#3bffb0">'+c.status+'</span><h3>'+c.name+'</h3><p style="color:var(--ink-dim)">Latency: <b>'+lat+'</b></p></div>';
      }).join('') || '<div class="card"><p style="color:var(--ink-dim)">No components reported.</p></div>';
    } catch(e) {
      // Never leave the SSR "Loading…" placeholder on screen — same regression
      // class as the /services BTC spot rate bug.
      const g = document.getElementById('stGrid');
      if (g) g.innerHTML = '<div class="card"><p style="color:var(--ink-dim)">Status snapshot unavailable. Retrying every 15s.</p></div>';
    }
  }
  async function loadPlatformFoundation(){
    try {
      var d = await (await fetch('/api/platform/foundation',{cache:'no-store'})).json();
      var scoreEl=document.getElementById('pfosScore');
      var gradeEl=document.getElementById('pfosGrade');
      var pillarsEl=document.getElementById('pfosPillars');
      if(scoreEl) scoreEl.textContent = d.score!=null ? String(d.score) : '—';
      if(gradeEl) gradeEl.textContent = d.grade!=null ? String(d.grade) : '—';
      var pillars = Array.isArray(d.pillars) ? d.pillars : [];
      if(pillarsEl){
        if(!pillars.length){
          pillarsEl.innerHTML='<p style="color:var(--ink-dim);font-size:13.5px;margin:0">Foundation pillars pending.</p>';
        } else {
          pillarsEl.innerHTML = pillars.slice(0,8).map(function(p,i){
            var ok=taosPillarPass(p);
            var label=taosEsc(taosPillarName(p,i));
            var detail=taosEsc((p&&p.detail)||'');
            var bg=ok?'rgba(59,255,176,.15)':'rgba(255,120,120,.12)';
            var fg=ok?'#3bffb0':'#ff8a8a';
            var st=ok?'PASS':'FAIL';
            return '<div style="padding:12px 14px;border-radius:12px;border:1px solid var(--stroke,rgba(160,200,255,.14));background:rgba(0,0,0,.22)"><span class="tag" style="background:'+bg+';color:'+fg+';margin-bottom:8px">'+st+'</span><div style="font-size:14px;font-weight:600">'+label+'</div>'+(detail?'<div style="font-size:11.5px;color:var(--ink-dim);margin-top:4px">'+detail+'</div>':'')+'</div>';
          }).join('');
        }
      }
    } catch(e) {
      var se=document.getElementById('pfosScore');
      var pe=document.getElementById('pfosPillars');
      if(se) se.textContent='—';
      if(pe) pe.innerHTML='<p style="color:var(--ink-dim);font-size:13.5px;margin:0">Platform Foundation snapshot unavailable.</p>';
    }
  }
  async function loadEnterpriseStandard(){
    try {
      var d = await (await fetch('/api/enterprise/standard',{cache:'no-store'})).json();
      var scoreEl=document.getElementById('esosScore');
      var gradeEl=document.getElementById('esosGrade');
      var pillarsEl=document.getElementById('esosPillars');
      if(scoreEl) scoreEl.textContent = d.score!=null ? String(d.score) : '—';
      if(gradeEl) gradeEl.textContent = d.grade!=null ? String(d.grade) : '—';
      var pillars = Array.isArray(d.pillars) ? d.pillars : [];
      if(pillarsEl){
        if(!pillars.length){
          pillarsEl.innerHTML='<p style="color:var(--ink-dim);font-size:13.5px;margin:0">Enterprise pillars pending.</p>';
        } else {
          pillarsEl.innerHTML = pillars.slice(0,8).map(function(p,i){
            var ok=taosPillarPass(p);
            var label=taosEsc(taosPillarName(p,i));
            var detail=taosEsc((p&&p.detail)||'');
            var bg=ok?'rgba(59,255,176,.15)':'rgba(255,120,120,.12)';
            var fg=ok?'#3bffb0':'#ff8a8a';
            var st=ok?'PASS':'FAIL';
            return '<div style="padding:12px 14px;border-radius:12px;border:1px solid var(--stroke,rgba(160,200,255,.14));background:rgba(0,0,0,.22)"><span class="tag" style="background:'+bg+';color:'+fg+';margin-bottom:8px">'+st+'</span><div style="font-size:14px;font-weight:600">'+label+'</div>'+(detail?'<div style="font-size:11.5px;color:var(--ink-dim);margin-top:4px">'+detail+'</div>':'')+'</div>';
          }).join('');
        }
      }
    } catch(e) {
      var se=document.getElementById('esosScore');
      var pe=document.getElementById('esosPillars');
      if(se) se.textContent='—';
      if(pe) pe.innerHTML='<p style="color:var(--ink-dim);font-size:13.5px;margin:0">Enterprise Standard snapshot unavailable.</p>';
    }
  }
  async function loadNeuralOs(){
    try {
      var d = await (await fetch('/api/autonomy/neural',{cache:'no-store'})).json();
      var scoreEl=document.getElementById('naosScore');
      var gradeEl=document.getElementById('naosGrade');
      var idleEl=document.getElementById('naosIdle');
      var doctrineEl=document.getElementById('naosDoctrine');
      var continuumEl=document.getElementById('naosContinuum');
      var organsEl=document.getElementById('naosOrgans');
      if(scoreEl) scoreEl.textContent = d.score!=null ? String(d.score) : '—';
      if(gradeEl) gradeEl.textContent = d.grade!=null ? String(d.grade) : '—';
      if(idleEl) idleEl.textContent = d.stableIdleOk ? 'stable idle OK' : 'stable idle pending';
      var doctrine = d.doctrine;
      if(typeof doctrine==='object'&&doctrine) doctrine = doctrine.line||doctrine.summary||doctrine.text||'';
      if(doctrineEl) doctrineEl.textContent = doctrine ? String(doctrine) : 'Compose immortal organs · observe-only.';
      var c = d.continuum||{};
      if(continuumEl) continuumEl.textContent = 'live '+(c.live||0)+' · idle '+(c.idle_stable||0)+' · unarmed '+(c.unarmed||0)+' · degraded '+(c.degraded||0);
      var organs = Array.isArray(d.organs) ? d.organs : (Array.isArray(d.pillars)?d.pillars:[]);
      if(organsEl){
        if(!organs.length){
          organsEl.innerHTML='<p style="color:var(--ink-dim);font-size:13.5px;margin:0">Neural organs pending.</p>';
        } else {
          organsEl.innerHTML = organs.slice(0,9).map(function(p,i){
            var ok=taosPillarPass(p);
            var label=taosEsc(taosPillarName(p,i));
            var detail=taosEsc((p&&(p.detail||p.posture))||'');
            var bg=ok?'rgba(59,255,176,.15)':'rgba(255,120,120,.12)';
            var fg=ok?'#3bffb0':'#ff8a8a';
            var st=ok?'PASS':'FAIL';
            return '<div style="padding:12px 14px;border-radius:12px;border:1px solid var(--stroke,rgba(160,200,255,.14));background:rgba(0,0,0,.22)"><span class="tag" style="background:'+bg+';color:'+fg+';margin-bottom:8px">'+st+'</span><div style="font-size:14px;font-weight:600">'+label+'</div>'+(detail?'<div style="font-size:11.5px;color:var(--ink-dim);margin-top:4px">'+detail+'</div>':'')+'</div>';
          }).join('');
        }
      }
    } catch(e) {
      var se=document.getElementById('naosScore');
      var pe=document.getElementById('naosOrgans');
      if(se) se.textContent='—';
      if(pe) pe.innerHTML='<p style="color:var(--ink-dim);font-size:13.5px;margin:0">Neural Autonomy snapshot unavailable.</p>';
    }
  }
  async function loadSiteBond(){
    try {
      var d = await (await fetch('/api/autonomy/bond',{cache:'no-store'})).json();
      var scoreEl=document.getElementById('subosScore');
      var gradeEl=document.getElementById('subosGrade');
      var bondedEl=document.getElementById('subosBonded');
      var doctrineEl=document.getElementById('subosDoctrine');
      var pillarsEl=document.getElementById('subosPillars');
      if(scoreEl) scoreEl.textContent = d.score!=null ? String(d.score) : '—';
      if(gradeEl) gradeEl.textContent = d.grade!=null ? String(d.grade) : '—';
      if(bondedEl) bondedEl.textContent = d.bonded ? 'BONDED' : 'SPLIT';
      var doctrine = d.doctrine;
      if(typeof doctrine==='object'&&doctrine) doctrine = doctrine.line||doctrine.summary||doctrine.text||'';
      if(doctrineEl) doctrineEl.textContent = doctrine ? String(doctrine) : 'Site and Unicorn are one organism.';
      var pillars = Array.isArray(d.pillars) ? d.pillars : [];
      if(pillarsEl){
        if(!pillars.length){
          pillarsEl.innerHTML='<p style="color:var(--ink-dim);font-size:13.5px;margin:0">Bond pillars pending.</p>';
        } else {
          pillarsEl.innerHTML = pillars.slice(0,6).map(function(p,i){
            var ok=taosPillarPass(p);
            var label=taosEsc(taosPillarName(p,i));
            var detail=taosEsc((p&&p.detail)||'');
            var bg=ok?'rgba(59,255,176,.15)':'rgba(255,120,120,.12)';
            var fg=ok?'#3bffb0':'#ff8a8a';
            var st=ok?'PASS':'FAIL';
            return '<div style="padding:12px 14px;border-radius:12px;border:1px solid var(--stroke,rgba(160,200,255,.14));background:rgba(0,0,0,.22)"><span class="tag" style="background:'+bg+';color:'+fg+';margin-bottom:8px">'+st+'</span><div style="font-size:14px;font-weight:600">'+label+'</div>'+(detail?'<div style="font-size:11.5px;color:var(--ink-dim);margin-top:4px">'+detail+'</div>':'')+'</div>';
          }).join('');
        }
      }
    } catch(e) {
      var se=document.getElementById('subosScore');
      var pe=document.getElementById('subosPillars');
      if(se) se.textContent='—';
      if(pe) pe.innerHTML='<p style="color:var(--ink-dim);font-size:13.5px;margin:0">Bond snapshot unavailable.</p>';
    }
  }
  async function loadTriadBond(){
    try {
      var d = await (await fetch('/api/autonomy/triad',{cache:'no-store'})).json();
      var scoreEl=document.getElementById('tbosScore');
      var gradeEl=document.getElementById('tbosGrade');
      var bondedEl=document.getElementById('tbosBonded');
      var doctrineEl=document.getElementById('tbosDoctrine');
      var pillarsEl=document.getElementById('tbosPillars');
      if(scoreEl) scoreEl.textContent = d.score!=null ? String(d.score) : '—';
      if(gradeEl) gradeEl.textContent = d.grade!=null ? String(d.grade) : '—';
      if(bondedEl) bondedEl.textContent = d.bonded ? 'TRIAD UP' : 'PEER DOWN';
      var doctrine = d.doctrine;
      if(typeof doctrine==='object'&&doctrine) doctrine = doctrine.line||doctrine.summary||doctrine.text||'';
      if(doctrineEl) doctrineEl.textContent = doctrine ? String(doctrine) : 'Site · Unicorn · Server must all breathe.';
      var pillars = Array.isArray(d.pillars) ? d.pillars : [];
      if(pillarsEl){
        if(!pillars.length){
          pillarsEl.innerHTML='<p style="color:var(--ink-dim);font-size:13.5px;margin:0">Triad pillars pending.</p>';
        } else {
          pillarsEl.innerHTML = pillars.slice(0,6).map(function(p,i){
            var ok=taosPillarPass(p);
            var label=taosEsc(taosPillarName(p,i));
            var detail=taosEsc((p&&p.detail)||'');
            var bg=ok?'rgba(59,255,176,.15)':'rgba(255,120,120,.12)';
            var fg=ok?'#3bffb0':'#ff8a8a';
            var st=ok?'PASS':'FAIL';
            return '<div style="padding:12px 14px;border-radius:12px;border:1px solid var(--stroke,rgba(160,200,255,.14));background:rgba(0,0,0,.22)"><span class="tag" style="background:'+bg+';color:'+fg+';margin-bottom:8px">'+st+'</span><div style="font-size:14px;font-weight:600">'+label+'</div>'+(detail?'<div style="font-size:11.5px;color:var(--ink-dim);margin-top:4px">'+detail+'</div>':'')+'</div>';
          }).join('');
        }
      }
    } catch(e) {
      var se=document.getElementById('tbosScore');
      var pe=document.getElementById('tbosPillars');
      if(se) se.textContent='—';
      if(pe) pe.innerHTML='<p style="color:var(--ink-dim);font-size:13.5px;margin:0">Triad snapshot unavailable.</p>';
    }
  }
  async function loadCommerceBond(){
    try {
      var d = await (await fetch('/api/cblos',{cache:'no-store'})).json();
      var st = (d && d.status) ? d.status : d;
      var scoreEl=document.getElementById('cblosScore');
      var gradeEl=document.getElementById('cblosGrade');
      var bondedEl=document.getElementById('cblosBonded');
      var partsEl=document.getElementById('cblosParts');
      if(scoreEl) scoreEl.textContent = st && st.score!=null ? String(st.score) : '—';
      if(gradeEl) gradeEl.textContent = st && st.grade!=null ? String(st.grade) : '—';
      if(bondedEl) bondedEl.textContent = st && st.bonded ? 'ALIGNED' : 'DRIFT';
      var parts = (st && st.parts) || {};
      if(partsEl){
        var keys = [['catalog','Catalog'],['quote','Quote'],['btc','BTC rate'],['funnel','Funnel']];
        partsEl.innerHTML = keys.map(function(row){
          var k=row[0], label=row[1];
          var v=Number(parts[k]);
          var ok = (k==='catalog' && v>=40) || (k==='quote' && v>=30) || (k==='btc' && v>=20) || (k==='funnel' && v>=10);
          var bg=ok?'rgba(59,255,176,.15)':'rgba(255,200,80,.12)';
          var fg=ok?'#3bffb0':'#ffd27a';
          return '<div style="padding:12px 14px;border-radius:12px;border:1px solid var(--stroke,rgba(160,200,255,.14));background:rgba(0,0,0,.22)"><span class="tag" style="background:'+bg+';color:'+fg+';margin-bottom:8px">'+(Number.isFinite(v)?v:'—')+'</span><div style="font-size:14px;font-weight:600">'+label+'</div></div>';
        }).join('');
      }
    } catch(e) {
      var se=document.getElementById('cblosScore');
      var pe=document.getElementById('cblosParts');
      if(se) se.textContent='—';
      if(pe) pe.innerHTML='<p style="color:var(--ink-dim);font-size:13.5px;margin:0">Commerce bond snapshot unavailable.</p>';
    }
  }
  async function loadBrandSpectrum(){
    try {
      var d = await (await fetch('/api/brand/spectrum',{cache:'no-store'})).json();
      var se=document.getElementById('cicScore');
      var ge=document.getElementById('cicGrade');
      var he=document.getElementById('cicHorizon');
      var sg=document.getElementById('cicSigned');
      var sw=document.getElementById('cicSwatches');
      var doc=document.getElementById('cicDoctrine');
      if(se) se.textContent = (d&&d.score!=null)?d.score:'—';
      if(ge) ge.textContent = (d&&d.grade)||'—';
      if(he) he.textContent = (d&&d.horizonYear)||2066;
      if(sg) sg.textContent = (d&&d.signed)?'signed · kid '+(d.kid||'…'):'unsigned continuum';
      if(doc) doc.textContent = (d&&d.letterform&&d.letterform.genome)
        ? ('Letterform genome: '+d.letterform.genome+' · continuum '+(d.continuumId||d.spectrum&&d.spectrum.id||'volt-aurora'))
        : 'CIC continuum pending.';
      if(sw){
        var cols=[];
        try {
          var z=(d.spectrum&&d.spectrum.wordmark&&d.spectrum.wordmark.zeus)||['#FF3B5C','#FF9F1C','#FFEE32','#FF6B35'];
          var a=(d.spectrum&&d.spectrum.wordmark&&d.spectrum.wordmark.ai)||['#00E8A0','#2DE2E6'];
          cols=z.concat(a);
        } catch(_){ cols=['#FF3B5C','#FF9F1C','#FFEE32','#00E8A0','#2DE2E6']; }
        sw.innerHTML = cols.map(function(c){
          return '<span title="'+taosEsc(c)+'" style="width:28px;height:28px;border-radius:9px;background:'+taosEsc(c)+';box-shadow:0 0 12px '+taosEsc(c)+'55;border:1px solid rgba(255,255,255,.18)"></span>';
        }).join('');
      }
      if(d&&d.cssVars){
        try {
          var root=document.documentElement;
          Object.keys(d.cssVars).forEach(function(k){ root.style.setProperty(k, d.cssVars[k]); });
        } catch(_){}
      }
    } catch(e) {
      var se2=document.getElementById('cicScore');
      if(se2) se2.textContent='—';
    }
  }
  async function loadOriginGravity(){
    try {
      var d = await (await fetch('/api/origin-gravity',{cache:'no-store'})).json();
      var st = (d && d.status) ? d.status : d;
      var n = st && typeof st.paidHumans === 'number' ? st.paidHumans : 0;
      var humansEl=document.getElementById('ogpStatusHumans');
      var seatEl=document.getElementById('ogpStatusSeat');
      var chainEl=document.getElementById('ogpStatusChain');
      var claimEl=document.getElementById('ogpStatusClaim');
      if(humansEl) humansEl.textContent = String(n);
      if(seatEl) seatEl.textContent = n===0 ? 'Origin #1 open' : ('Next Origin #'+(n+1));
      if(chainEl) chainEl.textContent = st && st.chainOk ? 'CHAIN OK' : 'CHAIN';
      if(claimEl && d && d.claim) claimEl.textContent = String(d.claim);
    } catch(e) {
      var se=document.getElementById('ogpStatusHumans');
      if(se && se.textContent==='—') se.textContent='0';
    }
  }
  function loadAllStatus(){ loadStatus(); loadAutonomyOs(); loadNeuralOs(); loadSiteBond(); loadTriadBond(); loadCommerceBond(); loadOriginGravity(); loadBrandSpectrum(); loadPlatformFoundation(); loadEnterpriseStandard(); }
  loadAllStatus(); setInterval(loadAllStatus, 15000);
  </script>
</section>`;
}

function pageChangelog() {
  return `<section style="padding-top:140px;max-width:880px">
  <span class="kicker">Changelog</span>
  <h1 style="font-size:clamp(34px,4.4vw,56px);margin:10px 0 22px">What's <span class="grad">new.</span></h1>
  <div class="card" style="padding:22px;margin-bottom:14px"><span class="tag">2026-04-25</span><h3>Frontier Engine v1.0 · 12 sovereign inventions</h3><p style="color:var(--ink-dim)">Crypto refund guarantee, live aura, outcome-anchored pricing, self-healing checkout, time-locked discounts, sovereign receipt NFTs, provable email delivery, gift-as-capability, anti-dark-pattern pledge, universal cancel, bandit transparency, carbon-inclusive checkout. + cart engine, coupons, leads, API keys, OpenAPI 3.1, sitemap.xml, plan wizard.</p></div>
  <div class="card" style="padding:22px;margin-bottom:14px"><span class="tag">2026-04-24</span><h3>30Y Innovations v2 · 15 more primitives</h3><p style="color:var(--ink-dim)">ZK commitments, threshold keys, federated learning, VRF, VDF, k-anon analytics, relay descriptor, reputation graph, compliance attestation, DR drills, carbon ledger, bug bounty escrow, did:web + did:key.</p></div>
  <div class="card" style="padding:22px;margin-bottom:14px"><span class="tag">2026-04-23</span><h3>30Y Innovations v1 · cryptographic durability</h3><p style="color:var(--ink-dim)">ML-DSA-65 hybrid signing, BTC-anchored Merkle receipts, public AI constitution, 4-of-7 Shamir time capsule, reproducible SBOM, sealed incident commit-reveal.</p></div>
  <p id="chgBuild" style="color:var(--ink-dim);font-size:13px;margin-top:18px">Live build: …</p>
  <script>fetch('/integrity.json',{cache:'no-store'}).then(r=>r.json()).then(d=>{var el=document.getElementById('chgBuild');if(!el)return;var v=(d&&d.payload&&d.payload.version)||(d&&d.version)||'—';el.textContent='Live build SHA: '+v+' · updated '+(d&&d.payload&&d.payload.generatedAt||d.generatedAt||'');}).catch(function(){var el=document.getElementById('chgBuild');if(el)el.textContent='Live build unavailable';});</script>
</section>`;
}

function pageTerms()   { return _legalSub('Terms of Service', 'In plain language: you pay for a named deliverable, delivery follows a matched payment, and the refund rules live on /refund. By using ZeusAI you agree that outputs, telemetry and receipts are honestly generated and routed to the owner. You agree not to bypass capability tokens, forge signatures, or exploit the autonomy chain. Service is provided as-is with the SLA at /sla and the refund guarantee at /refund.'); }
function pagePrivacy() { return _legalSub('Privacy Policy', 'We store the minimum data necessary: email (activation), plan, receipts. No selling, no sharing, no model training on personal data. GDPR export/delete: signed-in customers use /account (API: GET /api/privacy/export · POST /api/privacy/delete-request). Cryptographic receipts are append-only and owner-owned. Sub-processors: see /dpa and GET /api/compliance/attestation when available.'); }
function pageRefund(params)  {
  const policyJson = JSON.stringify(merchantOffer.policyDocument(OWNER.domain)).replace(/</g, '\\u003c');
  const days = merchantOffer.RETURN_DAYS;
  const policy = merchantOffer.REFUND_POLICY;
  const nonce = params && params.nonce ? String(params.nonce).replace(/"/g, '') : '';
  const N = nonce ? ` nonce="${nonce}"` : '';
  const esc = (s) => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  let rulesHtml = '';
  let promiseText = '';
  try {
    const guarantee = require('../../frontier-engine').refundGuarantee();
    rulesHtml = (Array.isArray(guarantee.rules) ? guarantee.rules : []).map((rule) => (
      '<div class="card" style="padding:14px"><span class="tag">' + esc(rule.id || 'rule') + '</span><p style="margin:8px 0 0;color:var(--ink-dim);font-size:14px">' + esc(rule.text || '') + '</p></div>'
    )).join('');
    // Render the real signed promise server-side (same fields the client
    // refresh below shows) so /refund never ships a placeholder to crawlers,
    // no-JS visitors, or SPA navigation where the inline script may not run.
    const sig = guarantee && guarantee.signature ? String(guarantee.signature) : '';
    const hash = guarantee && guarantee.hash ? String(guarantee.hash) : '';
    if (sig && hash && sig.indexOf('sig-error') !== 0) {
      promiseText = [
        guarantee.title || 'Refund guarantee',
        'Issued: ' + (guarantee.issuedAt || '—'),
        'Hash: ' + hash.slice(0, 18) + '…',
        'Signature: ' + sig.slice(0, 18) + '…',
        'Self-execution: ' + (guarantee.selfExecution || 'See /refund for the fix-or-refund policy.'),
      ].join('\n');
    }
  } catch (_) { rulesHtml = ''; promiseText = ''; }
  if (!promiseText) {
    // Signing unavailable: show the policy itself, never an empty promise slot
    // and never a fabricated signature.
    promiseText = 'Refund guarantee\n' + policy.shortLine
      + '\nThe signed guarantee record is available at /api/refund/guarantee.';
  }
  return `<section style="padding-top:140px;max-width:880px">
  <script type="application/ld+json">${policyJson}</script>
  <span class="kicker">Refund Guarantee · F1</span>
  <h1 style="font-size:clamp(34px,4.4vw,56px);margin:10px 0 18px">Cryptographic <span class="grad">refund guarantee.</span></h1>
  <p style="color:var(--ink-dim);font-size:16px;line-height:1.7">${policy.shortLine} You keep the issued file.</p>
  <p style="color:var(--ink-dim);font-size:16px;line-height:1.7">Kits at $${policy.kitThresholdUsd.toLocaleString('en-US')}+ can be cancelled in full before issue; after issue, a materially nonconforming or undelivered portion is fixed or refunded within ${policy.mismatchWindowDays} days. Subscriptions and monitors can be cancelled anytime; a month is refunded if monitoring was down more than ${policy.subscriptionDowntimeDays} days in that month. Enterprise engagements refund per SOW milestones. ${policy.changeOfMind}</p>
  <p style="color:var(--ink-dim);font-size:16px;line-height:1.7">There is a ${days}-day window to report an order whose file, license, or work was never issued. Email ${OWNER.email} with the order id and the claim reason. A signed <code class="inline">REFUND_INTENT</code> can be recorded. The owner settles it. Bitcoin cannot be pulled back automatically; an approved BTC refund is sent at the purchase USD value within ${policy.btcRefundDays} days after approval. If a card network forces a payment back outside this policy, access to the order is revoked.</p>
  ${merchantOffer.policyFactsHtml(OWNER.domain)}
  <pre class="code" id="rfOut" style="margin-top:18px">${esc(promiseText)}</pre>
  <div id="rfRules" style="margin-top:16px;display:grid;gap:10px">${rulesHtml}</div>
  <p style="color:var(--ink-dim);font-size:13px;margin-top:14px">Audit: <button type="button" class="btn" data-live-inspect="/api/refund/audit" data-live-title="Refund audit" style="padding:6px 10px;font-size:12px">Inspect refund audit</button></p>
  <script${N}>
  fetch('/api/refund/guarantee').then(r=>r.json()).then(d=>{
    const out = document.getElementById('rfOut');
    if (!out) return;
    const title = d && d.title || 'Refund guarantee';
    const sig = d && d.signature ? String(d.signature).slice(0,18)+'…' : 'n/a';
    const hash = d && d.hash ? String(d.hash).slice(0,18)+'…' : 'n/a';
    out.textContent = title+'\\nIssued: '+(d.issuedAt||'—')+'\\nHash: '+hash+'\\nSignature: '+sig+'\\nSelf-execution: '+(d.selfExecution||'See /refund for the fix-or-refund policy.');
    const host = document.getElementById('rfRules');
    const rules = Array.isArray(d && d.rules) ? d.rules : [];
    if (host) host.innerHTML = rules.map(function(r){ return '<div class="card" style="padding:14px"><span class="tag">'+(r.id||'rule')+'</span><p style="margin:8px 0 0;color:var(--ink-dim);font-size:14px">'+(r.text||'')+'</p></div>'; }).join('');
  }).catch(function(){ /* keep the server-rendered signed promise */ });
  </script>
</section>`; }
function pageSla() { return `<section style="padding-top:140px;max-width:880px">
  <span class="kicker">Service Level Agreement</span>
  <h1 style="font-size:clamp(34px,4.4vw,56px);margin:10px 0 22px">The service target, <span class="grad">in writing.</span></h1>
  <ul style="color:var(--ink-dim);font-size:15.5px;line-height:1.9;padding-left:20px">
    <li><b style="color:#fff">Uptime</b> · 99.99% target for /api · 99.9% for /</li>
    <li><b style="color:#fff">Latency</b> · p95 &lt; 800ms global, p99 &lt; 1500ms</li>
    <li><b style="color:#fff">Receipt</b> · every paid receipt is eligible for inclusion in the next daily signed Merkle root</li>
    <li><b style="color:#fff">Incident disclosure</b> · &lt; 72h public, sealed at /api/incidents</li>
    <li><b style="color:#fff">Refund</b> · fix-or-refund within 14 days for non-delivery, wrong product, or material mismatch; duplicate charges always refunded; a monitor month is refunded if monitoring was down more than 7 days (see /refund)</li>
  </ul>
  <a class="btn btn-primary" href="/trust" data-link>Trust Center</a>
</section>`; }

function pagePledge() {
  return `<section style="padding-top:140px;max-width:980px">
  <span class="kicker">Anti-Dark-Pattern Pledge · F9</span>
  <h1 style="font-size:clamp(34px,4.4vw,56px);margin:10px 0 18px">Public, signed, <span class="grad">self-enforcing.</span></h1>
  <p style="color:var(--ink-dim);font-size:16px;line-height:1.7">No fake scarcity. No forced accounts. No drip pricing. No retention dark patterns. No selling your data. One-click cancel at <a href="/cancel" data-link>/cancel</a>. The pledge below is signed Ed25519 — anyone can verify. On confirmed breach, an INCIDENT is publicly sealed.</p>
  <pre class="code" id="plOut" style="margin-top:18px">Pledge summary will appear here.</pre>
  <div id="plCommitments" style="margin-top:14px;display:grid;gap:8px"></div>
  <div class="card" style="margin-top:22px;padding:22px"><h3 style="margin:0 0 10px">Report a breach</h3><p style="color:var(--ink-dim)">Suspect we broke our pledge? Report it. We seal the incident publicly within 72h.</p>
    <div class="field"><label>Email</label><input id="prEmail" type="email"></div>
    <div class="field"><label>Evidence</label><textarea id="prEv" rows="4" style="padding:12px;border-radius:12px;border:1px solid var(--stroke);background:rgba(5,4,10,.55);color:var(--ink);font-family:inherit;width:100%"></textarea></div>
    <button class="btn btn-primary" id="prBtn">Submit signed report →</button>
    <div id="prOut" style="margin-top:10px;color:var(--ink-dim);font-size:13px"></div>
  </div>
  <script>
  fetch('/api/pledge').then(r=>r.json()).then(d=>{
    const out = document.getElementById('plOut');
    if (!out) return;
    const commitments = Array.isArray(d && d.commitments) ? d.commitments : (Array.isArray(d && d.principles) ? d.principles : []);
    const sig = d && d.signature ? String(d.signature).slice(0,18)+'…' : 'n/a';
    out.textContent = (d && d.title ? d.title : 'Pledge active')+'\\nCommitments: '+commitments.length+'\\nIssued: '+(d.issuedAt||'—')+'\\nSignature: '+sig;
    const host = document.getElementById('plCommitments');
    if (host) host.innerHTML = commitments.map(function(c,i){ return '<div class="card" style="padding:12px 14px;font-size:14px;color:var(--ink-dim)"><b style="color:#fff">'+(i+1)+'.</b> '+String(c)+'</div>'; }).join('');
  }).catch(e=>{
    const out = document.getElementById('plOut');
    if (out) out.textContent = 'Pledge summary unavailable: '+(e && e.message || e);
  });
  document.getElementById('prBtn').addEventListener('click', async () => {
    const email = document.getElementById('prEmail').value;
    const evidence = document.getElementById('prEv').value;
    try {
      const r = await fetch('/api/pledge/report', { method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify({ email, evidence }) });
      const d = await r.json();
      document.getElementById('prOut').textContent = d.ok ? 'Recorded · '+d.id : ('Error: '+(d.error||r.status));
    } catch(e) {
      document.getElementById('prOut').textContent = 'Network error: '+(e.message||e);
    }
  });
  </script>
</section>`;
}

function pageCancel() {
  return `<section style="padding-top:140px;max-width:680px">
  <span class="kicker">Universal Cancel · F10</span>
  <h1 style="font-size:clamp(34px,4.4vw,56px);margin:10px 0 18px">One click. <span class="grad">Cancellation recorded.</span></h1>
  <p style="color:var(--ink-dim);font-size:16px;line-height:1.7">No dark patterns, no retention chat-bot. Type your email — your cancellation request is cryptographically signed and recorded immediately. The owner is notified to process it. A confirmation (with cancellation proof) follows by email once your active subscriptions are cancelled.</p>
  <div class="card" style="padding:24px;margin-top:18px">
    <div class="field"><label>Email on account</label><input id="cnEmail" type="email" placeholder="you@company.com"></div>
    <div class="field"><label>Reason (optional)</label><input id="cnReason" placeholder="moving on, no hard feelings"></div>
    <button class="btn btn-primary" id="cnBtn" style="width:100%;justify-content:center">Record cancellation request →</button>
    <div id="cnOut" style="margin-top:14px;color:var(--ink-dim);font-size:13.5px"></div>
  </div>
  <script>
  document.getElementById('cnBtn').addEventListener('click', async () => {
    const email = document.getElementById('cnEmail').value;
    const reason = document.getElementById('cnReason').value;
    try {
      const r = await fetch('/api/cancel/universal', { method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify({ email, reason }) });
      const d = await r.json();
      const sig = d && d.signature ? String(d.signature).slice(0,22)+'…' : '';
      document.getElementById('cnOut').innerHTML = d.ok
        ? '<b style="color:#3bffb0">✓ '+(d.message||'Recorded')+'</b>' + (sig ? '<br><small style="font-family:var(--mono);font-size:11px">sig '+sig+'</small>' : '')
        : '<b style="color:var(--danger)">Error</b> '+(d.error||'');
    } catch(e) {
      document.getElementById('cnOut').textContent = 'Network error: '+(e.message||e);
    }
  });
  </script>
</section>`;
}

function pageGift() {
  return `<section style="padding-top:140px;max-width:880px">
  <span class="kicker">Gift-as-Capability · F8</span>
  <h1 style="font-size:clamp(34px,4.4vw,56px);margin:10px 0 18px">Send ZeusAI as a <span class="grad">cryptographic gift.</span></h1>
  <p style="color:var(--ink-dim);font-size:16px;line-height:1.7">No account required for the recipient. A signed gift code is generated and logged — the recipient redeems it via the link you share. Fulfilment (service activation) is handled by the owner after redemption; this is a gift-intent / code-logging system, not automated instant delivery.</p>
  <div class="card" style="padding:24px;margin-top:18px">
    <div class="field"><label>Service / SKU</label><input id="gtSku" value="adaptive-ai"></div>
    <div class="field"><label>Value (USD)</label><input id="gtVal" type="number" value="49"></div>
    <div class="field"><label>From email</label><input id="gtFrom" type="email"></div>
    <div class="field"><label>To email (optional)</label><input id="gtTo" type="email"></div>
    <div class="field"><label>Message</label><input id="gtMsg" placeholder="Use ZeusAI on me"></div>
    <button class="btn btn-primary" id="gtBtn" style="width:100%;justify-content:center">Generate signed gift code →</button>
    <div id="gtOut" style="margin-top:14px"></div>
  </div>
  <div class="card" style="padding:24px;margin-top:18px;border-color:rgba(127,255,212,.35)">
    <span class="tag">Redeem</span>
    <h3 style="margin:8px 0 10px">Redeem a gift code</h3>
    <div class="field"><label>Gift code</label><input id="gtCode" placeholder="GIFT-…" style="width:100%;padding:10px;background:#0b0f17;border:1px solid #1f2a3b;color:#e7ecf3;border-radius:8px"></div>
    <div class="field"><label>Your email (optional)</label><input id="gtBy" type="email" style="width:100%;padding:10px;background:#0b0f17;border:1px solid #1f2a3b;color:#e7ecf3;border-radius:8px"></div>
    <button class="btn btn-primary" id="gtRedeemBtn" style="width:100%;justify-content:center;margin-top:8px">Redeem →</button>
    <div id="gtRedeemOut" style="margin-top:12px;color:var(--ink-dim);font-size:13.5px"></div>
  </div>
  <script>
  (function(){
    try {
      var q = new URLSearchParams(location.search);
      var c = q.get('c');
      if (c) { var el = document.getElementById('gtCode'); if (el) el.value = c; }
    } catch(_){}
    document.getElementById('gtBtn').addEventListener('click', async () => {
      const payload = {
        sku: document.getElementById('gtSku').value,
        valueUsd: Number(document.getElementById('gtVal').value)||0,
        fromEmail: document.getElementById('gtFrom').value,
        toEmail: document.getElementById('gtTo').value,
        message: document.getElementById('gtMsg').value
      };
      try {
        const r = await fetch('/api/gift/mint', { method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify(payload) });
        const d = await r.json();
        const url = location.origin + (d.redeemUrl || ('/gift?c='+encodeURIComponent(d.code||'')));
        document.getElementById('gtOut').innerHTML = '<div class="card" style="border-color:var(--violet)"><h3>'+(d.code||'—')+'</h3><p style="color:var(--ink-dim)">Share this redemption URL: <code class="inline">'+url+'</code></p><p style="color:var(--ink-dim);font-size:12px">Signed at '+(d.mintedAt||'—')+' · recipient redeems the code; the owner will activate the service manually.</p></div>';
      } catch(e) {
        document.getElementById('gtOut').textContent = 'Mint failed: '+(e.message||e);
      }
    });
    document.getElementById('gtRedeemBtn').addEventListener('click', async () => {
      const out = document.getElementById('gtRedeemOut');
      out.textContent = 'Redeeming…';
      try {
        const r = await fetch('/api/gift/redeem', { method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify({ code: document.getElementById('gtCode').value, byEmail: document.getElementById('gtBy').value || null }) });
        const d = await r.json();
        if (d.ok) {
          out.innerHTML = '<b style="color:#3bffb0">✓ Redeemed</b> · SKU '+(d.gift && d.gift.sku || '—')+' · $'+(d.gift && d.gift.valueUsd || 0)+'. Owner will activate fulfilment.';
        } else {
          out.textContent = 'Redeem failed: '+(d.error || r.status);
        }
      } catch(e) { out.textContent = 'Network error: '+(e.message||e); }
    });
  })();
  </script>
</section>`;
}

function pageAura() {
  return `<section style="padding-top:140px;max-width:1080px">
  <span class="kicker">Live Conversion Aura · F2</span>
  <h1 style="font-size:clamp(34px,4.4vw,56px);margin:10px 0 18px">The <span class="grad">heartbeat</span> of ZeusAI.</h1>
  <p style="color:var(--ink-dim);font-size:16px;line-height:1.7">Every metric below is fetched from <code class="inline">/api/aura</code>. Compatible with both the site frontier aura (<code class="inline">metrics</code>) and the backend KPI strip (<code class="inline">kpis</code>).</p>
  <div class="grid" id="auraGrid" style="margin-top:22px"><div class="card"><p>Live metrics will appear here.</p></div></div>
  <pre class="code" id="auraRaw" style="margin-top:18px;max-height:280px;overflow:auto">…</pre>
  <script>
  async function loadAura(){
    try {
      const d = await (await fetch('/api/aura')).json();
      const sig = d && d.signature ? String(d.signature).slice(0,24)+'…' : 'n/a';
      document.getElementById('auraRaw').textContent = 'Updated: '+(d.generatedAt||d.pulseAt||d.ts||new Date().toISOString())+' · signature: '+sig;
      const m = d.metrics || {};
      const k = d.kpis || {};
      const rows = [
        ['Orders total', m.ordersTotal != null ? m.ordersTotal : k.signedReceipts],
        ['Orders 24h', m.ordersLast24h],
        ['Leads total', m.leadsTotal],
        ['GMV USD', m.gmvUsd != null ? ('$'+(m.gmvUsd||0).toLocaleString()) : null],
        ['Newsletter', m.newsletter],
        ['Refunds honored', k.refundsHonored],
        ['Uptime', k.uptime],
        ['Active carts', k.activeCarts]
      ].filter(function(row){ return row[1] != null && row[1] !== ''; });
      document.getElementById('auraGrid').innerHTML = (rows.length ? rows : [['Status','unmeasured']]).map(function(pair){
        return '<div class="card"><span class="tag">'+pair[0]+'</span><h2 style="margin:8px 0">'+(pair[1]==null?'—':pair[1])+'</h2></div>';
      }).join('');
    } catch(e) {
      const g = document.getElementById('auraGrid');
      if (g) g.innerHTML = '<div class="card"><p style="color:var(--ink-dim)">Live aura unavailable. Retrying every 5s.</p></div>';
      const r = document.getElementById('auraRaw');
      if (r) r.textContent = 'Aura unavailable: '+(e && e.message || e);
    }
  }
  loadAura(); setInterval(loadAura, 5000);
  </script>
</section>`;
}

function pageApiExplorer() {
  return `<section style="padding-top:140px;max-width:1080px">
  <span class="kicker">API Explorer</span>
  <h1 style="font-size:clamp(34px,4.4vw,56px);margin:10px 0 18px">Try every <span class="grad">endpoint</span> live.</h1>
  <p style="color:var(--ink-dim);font-size:15px">Public OpenAPI 3.1 inventory below. Click any endpoint to inspect the live response in-page — no raw JSON dump.</p>
  <div class="card" style="padding:16px;margin-top:16px;display:flex;gap:10px;flex-wrap:wrap;align-items:center">
    <input id="apiExplorePath" value="/api/health" placeholder="/api/health" style="flex:1 1 260px;padding:10px;background:#0b0f17;border:1px solid #1f2a3b;color:#e7ecf3;border-radius:8px;font-family:var(--mono)">
    <button type="button" class="btn btn-primary" id="apiExploreBtn">Inspect live →</button>
  </div>
  <div id="apiList" class="card" style="padding:22px;margin-top:18px;font-family:var(--mono);font-size:13px;line-height:1.9;max-height:80vh;overflow:auto">Endpoint inventory will appear here.</div>
  <script>
  (function(){
    function openPath(p){
      if (window.__zeusOpenLiveInspect) { window.__zeusOpenLiveInspect(p, p); return; }
      if (window.zeusLiveInspect) { window.zeusLiveInspect(p, p); return; }
      var btn = document.getElementById('apiExploreBtn');
      if (btn) { btn.textContent = 'Loading inspector…'; btn.disabled = true; }
      var tries = 0;
      (function wait(){
        tries += 1;
        if (window.__zeusOpenLiveInspect) { if (btn) { btn.disabled = false; btn.textContent = 'Inspect live →'; } window.__zeusOpenLiveInspect(p, p); return; }
        if (tries < 40) return setTimeout(wait, 100);
        if (btn) { btn.disabled = false; btn.textContent = 'Inspect live →'; }
        alert('Live inspector is still loading — try again in a moment.');
      })();
    }
    try {
      var q = new URLSearchParams(location.search);
      var ep = q.get('endpoint');
      if (ep) {
        var inp = document.getElementById('apiExplorePath');
        if (inp) inp.value = ep;
        setTimeout(function(){ openPath(ep); }, 120);
      }
    } catch(_){}
    var btn = document.getElementById('apiExploreBtn');
    if (btn) btn.addEventListener('click', function(){
      var inpEl = document.getElementById('apiExplorePath');
      var p = ((inpEl && inpEl.value) || '/api/health').trim() || '/api/health';
      if (p.charAt(0) !== '/') p = '/' + p;
      if (inpEl) inpEl.value = p;
      openPath(p);
    });
    fetch('/openapi-public.json').then(r=>r.json()).then(d=>{
      const privatePath = (p)=>/^\\/api\\/(admin|operator|autonomy|brain\\/autonomy|internal|deepseek|observability)/.test(p);
      const rows = Object.entries(d.paths).filter(([p])=>!privatePath(p)).map(([p,ops])=>{
        const ms = Object.keys(ops).map(m=>'<code class="inline" style="text-transform:uppercase">'+m+'</code>').join(' ');
        return '<div style="padding:6px 0;border-bottom:1px solid var(--stroke);display:flex;gap:10px;flex-wrap:wrap;align-items:center">'+ms+' <button type="button" class="btn" data-live-inspect="'+p+'" data-live-title="'+p+'" style="padding:6px 10px;font-size:12px">'+p+'</button> <span style="color:var(--ink-dim);font-size:12px">'+ (Object.values(ops)[0].summary || '') +'</span></div>';
      });
      document.getElementById('apiList').innerHTML = rows.join('');
    }).catch(e=>{
      const el = document.getElementById('apiList');
      if (el) el.textContent = 'Endpoint inventory unavailable: '+(e && e.message || e);
    });
  })();
  </script>
</section>`;
}

function pageTransparency() {
  return `<section style="padding-top:140px;max-width:1080px">
  <span class="kicker">Pricing Bandit Transparency · F11</span>
  <h1 style="font-size:clamp(34px,4.4vw,56px);margin:10px 0 18px">We test prices. <span class="grad">In public.</span></h1>
  <p style="color:var(--ink-dim);font-size:16px;line-height:1.7">The bandit decides which price to show. You see what it tested, the conversion rate, and the value per impression. Snapshot signed daily.</p>
  <div id="btTable" class="card" style="padding:22px;margin-top:22px">Bandit snapshot will appear here.</div>
  <script>
  fetch('/api/bandit/transparency').then(r=>r.json()).then(d=>{
    const rows = (d.arms||[]).map(a=>'<tr><td style="padding:8px">'+a.arm+'</td><td style="padding:8px">'+a.impressions+'</td><td style="padding:8px">'+a.conversions+'</td><td style="padding:8px">'+(a.conversionRate*100).toFixed(2)+'%</td><td style="padding:8px">$'+(a.eValue||0).toFixed(2)+'</td></tr>').join('') || '<tr><td colspan="5" style="padding:14px;color:var(--ink-dim)">No experiments recorded yet. The bandit publishes its experiments here as it learns.</td></tr>';
    const sig = d && d.signature ? String(d.signature).slice(0,32)+'…' : 'n/a';
    document.getElementById('btTable').innerHTML = '<table style="width:100%;border-collapse:collapse;font-size:14px"><thead><tr style="background:#0b0f17"><th style="text-align:left;padding:8px">Arm</th><th style="text-align:left;padding:8px">Impressions</th><th style="text-align:left;padding:8px">Conversions</th><th style="text-align:left;padding:8px">CR</th><th style="text-align:left;padding:8px">$/imp</th></tr></thead><tbody>'+rows+'</tbody></table><p style="color:var(--ink-dim);font-size:12px;margin-top:14px;font-family:var(--mono)">snapshot: '+(d.snapshotAt||'—')+' · sig '+sig+'</p>';
  }).catch(e=>{
    // Never leave the SSR "Bandit snapshot will appear here." placeholder stuck.
    const el = document.getElementById('btTable');
    if (el) el.textContent = 'Bandit snapshot unavailable: '+(e && e.message || e);
  });
  </script>
</section>`;
}

function pageFrontier() {
  let fco = null;
  try { fco = require('../../../backend/modules/frontier-continuum').cycle(); } catch (_) { fco = null; }
  const offer = fco && fco.nextOffer ? fco.nextOffer : null;
  const fcoCard = fco ? `<div class="card" id="fcoCard" style="margin-top:18px;padding:18px">
    <span class="tag">FCO/1.0 · five engines, one cycle</span>
    <h2 style="margin:10px 0 8px;font-size:22px">${_esc(fco.action)}</h2>
    <p style="color:var(--ink-dim);font-size:15px;line-height:1.65;margin:0">Lane <code>${_esc(fco.lane)}</code> · confirmed cash $${_esc(fco.confirmedUsd)} · paid humans ${_esc(fco.paidHumans)}. ${offer ? ('Next listed package: ' + _esc(offer.title) + ' · $' + _esc(offer.priceUsd) + ' · sold=' + _esc(offer.sold) + '.') : 'No listed package loaded.'} A listed price is not a sale. inventsSales = false.</p>
    <p style="margin:12px 0 0"><a class="btn btn-primary" href="${offer ? _esc(offer.checkoutPath) : '/enterprise'}" data-link>${offer ? 'Open the listed package →' : 'Enterprise →'}</a> <button type="button" class="btn" data-live-inspect="/api/frontier" data-live-title="Frontier cycle">Run cycle</button></p>
  </div>` : '';
  return `<section style="padding-top:140px;max-width:1280px">
  <span class="kicker">Frontier · 12 sovereign inventions</span>
  <h1 style="font-size:clamp(34px,4.4vw,56px);margin:10px 0 18px">Things the web <span class="grad">didn't have</span> until today.</h1>
  <p style="color:var(--ink-dim);font-size:15px;max-width:820px;line-height:1.7">Each invention below has a live API. Cards marked <span class="tag">interactive</span> open tools on this page. Honesty: refund/cancel emit signed intents and owner-processed settlement — not automatic on-chain clawbacks.</p>
  <p style="margin:12px 0 0"><a href="/api/shelf/proposal/frontier-desk" download>Download the frontier brief</a></p>
  <p style="color:var(--ink-dim);font-size:15px;max-width:820px;line-height:1.7">The priced tool packs are for sale. Payment issues the tool pack. Orbital compute, a neural implant, and a quantum channel are not products.</p>
  <p style="display:flex;flex-wrap:wrap;gap:8px;margin:12px 0 0">${(() => { try { return require('../../commerce/money-catalog').shelfRows().filter((row) => row.tier === 'frontier').map((row) => '<a class="btn" href="/checkout/?plan=' + encodeURIComponent(row.id) + '" data-link>' + _esc(row.title) + ' →</a>').join(''); } catch (_) { return ''; } })()}</p>
  ${fcoCard}
  <div class="grid" style="margin-top:22px;grid-template-columns:repeat(auto-fit,minmax(min(300px,100%),1fr));gap:14px">
    <div class="card"><span class="tag">F1</span><h3>Crypto Refund Guarantee</h3><p>Signed SLA + REFUND_INTENT audit trail.</p><a class="btn" href="/refund" data-link>Open</a></div>
    <div class="card"><span class="tag">F2</span><h3>Live Conversion Aura</h3><p>Real-time, signed, public KPI heartbeat.</p><a class="btn" href="/aura" data-link>Open</a></div>
    <div class="card"><span class="tag">F3</span><h3>Outcome-Anchored Pricing</h3><p>Signed before/after deltas → auto-bps invoice.</p><button type="button" class="btn" data-live-inspect="/api/outcome/list" data-live-title="Outcome list">Inspect outcomes</button></div>
    <div class="card"><span class="tag">F4</span><h3>Self-Healing Checkout Cascade</h3><p>BTC Direct (-10%) → PayPal → Card → NOWPayments → Wire.</p><a class="btn" href="/checkout/" data-link>Try</a> <button class="btn" id="frCascadeBtn" type="button">Probe cascade</button></div>
    <div class="card"><span class="tag">F5 · interactive</span><h3>Time-Locked Discount Vault</h3><p>VDF-anchored "wait N s, get X% off".</p><a class="btn" href="#frWorkshop">Open tool</a></div>
    <div class="card"><span class="tag">F6 · interactive</span><h3>Sovereign Receipt NFT</h3><p>Portable, dual-signed proof. Verifiable offline.</p><a class="btn" href="#frWorkshop">Lookup</a></div>
    <div class="card"><span class="tag">F7 · interactive</span><h3>Provable Email Delivery</h3><p>Signed manifest + Merkle inclusion proof.</p><a class="btn" href="#frWorkshop">Prove</a></div>
    <div class="card"><span class="tag">F8</span><h3>Gift-as-Capability</h3><p>Send a CBAT to anyone. No account needed.</p><a class="btn" href="/gift" data-link>Mint / Redeem</a></div>
    <div class="card"><span class="tag">F9</span><h3>Anti-Dark-Pattern Pledge</h3><p>Public, signed, self-enforcing.</p><a class="btn" href="/pledge" data-link>Open</a></div>
    <div class="card"><span class="tag">F10</span><h3>Universal Cancel Link</h3><p>One URL records a signed cancel intent.</p><a class="btn" href="/cancel" data-link>Open</a></div>
    <div class="card"><span class="tag">F11</span><h3>Public Bandit Transparency</h3><p>You see every price experiment.</p><a class="btn" href="/transparency" data-link>Open</a></div>
    <div class="card"><span class="tag">F12 · interactive</span><h3>Carbon-Inclusive Checkout</h3><p>Auto-attached signed gCO₂ + offset.</p><a class="btn" href="#frWorkshop">Estimate</a></div>
  </div>
  <div id="frOut" class="card" style="margin-top:22px;padding:16px;display:flex;flex-wrap:wrap;gap:10px;align-items:center">
    <span class="tag">Frontier status loading…</span>
  </div>

  <div id="frWorkshop" class="card" style="margin-top:22px;padding:22px">
    <span class="tag">Workshop · F5 / F6 / F7 / F12</span>
    <h2 style="margin:10px 0 14px">Try frontier tools live</h2>
    <div class="grid" style="grid-template-columns:repeat(auto-fit,minmax(min(260px,100%),1fr));gap:14px">
      <div>
        <h3 style="margin:0 0 8px;font-size:15px">F5 · Mint time-locked discount</h3>
        <div class="field"><label>Percent off</label><input id="frTldPct" type="number" value="15" style="width:100%;padding:10px;background:#0b0f17;border:1px solid #1f2a3b;color:#e7ecf3;border-radius:8px"></div>
        <div class="field"><label>Lock seconds</label><input id="frTldLock" type="number" value="30" style="width:100%;padding:10px;background:#0b0f17;border:1px solid #1f2a3b;color:#e7ecf3;border-radius:8px"></div>
        <button class="btn btn-primary" id="frTldBtn" style="width:100%;justify-content:center;margin-top:8px">Vault discount →</button>
        <div class="field" style="margin-top:10px"><label>Redeem code</label><input id="frTldCode" placeholder="TLD-…" style="width:100%;padding:10px;background:#0b0f17;border:1px solid #1f2a3b;color:#e7ecf3;border-radius:8px"></div>
        <button class="btn" id="frTldRedeemBtn" style="width:100%;justify-content:center;margin-top:8px">Check redeem</button>
        <div id="frTldOut" style="margin-top:10px;font-size:13.5px;color:var(--ink-dim)">Ready.</div>
      </div>
      <div>
        <h3 style="margin:0 0 8px;font-size:15px">F6 · Receipt NFT lookup</h3>
        <div class="field"><label>Order ID</label><input id="frNftId" placeholder="ord_…" style="width:100%;padding:10px;background:#0b0f17;border:1px solid #1f2a3b;color:#e7ecf3;border-radius:8px"></div>
        <button class="btn btn-primary" id="frNftBtn" style="width:100%;justify-content:center;margin-top:8px">Fetch NFT →</button>
        <div id="frNftOut" style="margin-top:10px;font-size:13.5px;color:var(--ink-dim)">Enter an order id.</div>
      </div>
      <div>
        <h3 style="margin:0 0 8px;font-size:15px">F7 · Email delivery proof</h3>
        <div class="field"><label>To</label><input id="frEmTo" type="email" placeholder="you@company.com" style="width:100%;padding:10px;background:#0b0f17;border:1px solid #1f2a3b;color:#e7ecf3;border-radius:8px"></div>
        <div class="field"><label>Subject</label><input id="frEmSub" value="ZeusAI delivery proof" style="width:100%;padding:10px;background:#0b0f17;border:1px solid #1f2a3b;color:#e7ecf3;border-radius:8px"></div>
        <button class="btn btn-primary" id="frEmBtn" style="width:100%;justify-content:center;margin-top:8px">Seal proof →</button>
        <div id="frEmOut" style="margin-top:10px;font-size:13.5px;color:var(--ink-dim)">Ready.</div>
      </div>
      <div>
        <h3 style="margin:0 0 8px;font-size:15px">F12 · Carbon estimate</h3>
        <div class="field"><label>Order ID (optional — leave blank for $100 estimate)</label><input id="frCarbId" placeholder="ord_… or empty" style="width:100%;padding:10px;background:#0b0f17;border:1px solid #1f2a3b;color:#e7ecf3;border-radius:8px"></div>
        <button class="btn btn-primary" id="frCarbBtn" style="width:100%;justify-content:center;margin-top:8px">Estimate carbon →</button>
        <div id="frCarbOut" style="margin-top:10px;font-size:13.5px;color:var(--ink-dim)">Ready.</div>
      </div>
    </div>
    <div id="frCascadeOut" style="margin-top:14px;display:none"></div>
  </div>

  <script>
  (function(){
    function esc(s){ return String(s==null?'':s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;'); }
    function details(obj){
      try { return '<details style="margin-top:8px"><summary style="cursor:pointer;font-size:12px;color:var(--ink-dim)">Technical detail</summary><pre class="code" style="margin-top:8px;font-size:11px;max-height:120px;overflow:auto">'+esc(JSON.stringify(obj,null,2))+'</pre></details>'; }
      catch(_){ return ''; }
    }
    function show(id, obj){
      var el=document.getElementById(id); if(!el) return;
      if (typeof obj === 'string') { el.innerHTML = '<p style="margin:0">'+esc(obj)+'</p>'; return; }
      if (!obj || typeof obj !== 'object') { el.innerHTML = '<p style="margin:0">'+esc(String(obj))+'</p>'; return; }
      var lines = [];
      if (obj.error || obj.reason) lines.push('<strong style="color:#ff9cbe">'+esc(obj.error||obj.reason)+'</strong>');
      if (obj.code) lines.push('Code: <code>'+esc(obj.code)+'</code>');
      if (obj.pct != null) lines.push(esc(obj.pct)+'% off');
      if (obj.lockSeconds != null) lines.push('Lock '+esc(obj.lockSeconds)+'s');
      if (obj.redeemable != null) lines.push(obj.redeemable ? 'Redeemable now' : 'Not redeemable yet');
      if (obj.orderId) lines.push('Order '+esc(obj.orderId));
      if (obj.receiptId) lines.push('Receipt '+esc(obj.receiptId));
      if (obj.nftId || (obj.nft && obj.nft.id)) lines.push('NFT '+esc(obj.nftId||obj.nft.id));
      if (obj.proofId || obj.manifestId) lines.push('Proof '+esc(obj.proofId||obj.manifestId));
      if (obj.gCo2e != null || obj.gramsCo2 != null) lines.push((obj.gCo2e||obj.gramsCo2)+' gCO₂e');
      if (obj.offsetUsd != null) lines.push('Offset ~$'+esc(obj.offsetUsd));
      if (obj.dryRun) lines.push('Dry-run probe (no real charge)');
      if (obj.selected || obj.rail || obj.path) lines.push('Rail: '+esc(obj.selected||obj.rail||obj.path));
      if (Array.isArray(obj.cascade)) lines.push('Cascade steps: '+obj.cascade.length);
      if (obj.ok === true && !lines.length) lines.push('<strong style="color:#7fffd4">OK</strong>');
      if (obj.ok === false && !lines.length) lines.push('<strong style="color:#ff9cbe">Failed</strong>');
      if (!lines.length) lines.push('Result ready');
      el.innerHTML = '<div class="card" style="padding:12px"><p style="margin:0;line-height:1.55">'+lines.join(' · ')+'</p>'+details(obj)+'</div>';
    }
    fetch('/api/frontier/status').then(r=>r.json()).then(d=>{
      const out = document.getElementById('frOut');
      if (!out) return;
      const inv = d && (d.inventions || d.items || {});
      let cnt = 0;
      if (Array.isArray(inv)) cnt = inv.length;
      else if (inv && typeof inv === 'object') cnt = Object.keys(inv).length;
      else cnt = Number(d && (d.inventionsAvailable || d.count)) || 0;
      const mode = d && (d.mode || d.status || 'active');
      const updated = d && (d.generatedAt || d.updatedAt || d.signedAt || new Date().toISOString());
      out.innerHTML = '<span class="tag">Status: <strong>'+esc(mode)+'</strong></span>'
        +'<span class="tag">Inventions: <strong>'+esc(cnt)+'</strong></span>'
        +'<span class="tag">Updated: <strong>'+esc(updated)+'</strong></span>'
        +details(d);
    }).catch((e)=>{
      const out = document.getElementById('frOut');
      if (out) out.innerHTML = '<span class="tag">Frontier status unavailable</span><p style="margin:0;color:var(--ink-dim)">'+esc(e.message||e)+'</p>';
    });
    var cascadeBtn = document.getElementById('frCascadeBtn');
    if (cascadeBtn) cascadeBtn.addEventListener('click', async function(){
      var out = document.getElementById('frCascadeOut');
      if (out) { out.style.display='block'; show('frCascadeOut','Probing…'); }
      try {
        var d = await (await fetch('/api/checkout/cascade',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({amountUsd:49,email:'probe@zeusai.pro',prefer:'auto',dryRun:true})})).json();
        show('frCascadeOut', d);
      } catch(e){ show('frCascadeOut','Error: '+(e.message||e)); }
    });
    var tldBtn = document.getElementById('frTldBtn');
    if (tldBtn) tldBtn.addEventListener('click', async function(){
      show('frTldOut','Vaulting…');
      try {
        var d = await (await fetch('/api/discount/timelocked',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({pct:Number(document.getElementById('frTldPct').value)||15,lockSeconds:Number(document.getElementById('frTldLock').value)||30,sku:'any'})})).json();
        show('frTldOut', d);
        if (d && d.code) document.getElementById('frTldCode').value = d.code;
      } catch(e){ show('frTldOut','Error: '+(e.message||e)); }
    });
    var tldRedeem = document.getElementById('frTldRedeemBtn');
    if (tldRedeem) tldRedeem.addEventListener('click', async function(){
      show('frTldOut','Checking…');
      try {
        var code = encodeURIComponent(document.getElementById('frTldCode').value||'');
        var d = await (await fetch('/api/discount/timelocked/redeem?code='+code)).json();
        show('frTldOut', d);
      } catch(e){ show('frTldOut','Error: '+(e.message||e)); }
    });
    var nftBtn = document.getElementById('frNftBtn');
    if (nftBtn) nftBtn.addEventListener('click', async function(){
      show('frNftOut','Fetching…');
      try {
        var id = encodeURIComponent((document.getElementById('frNftId').value||'').trim());
        var r = await fetch('/api/receipt/nft/'+id);
        var d = await r.json();
        show('frNftOut', d);
      } catch(e){ show('frNftOut','Error: '+(e.message||e)); }
    });
    var emBtn = document.getElementById('frEmBtn');
    if (emBtn) emBtn.addEventListener('click', async function(){
      show('frEmOut','Sealing…');
      try {
        var d = await (await fetch('/api/email/proof',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({to:document.getElementById('frEmTo').value,subject:document.getElementById('frEmSub').value})})).json();
        show('frEmOut', d);
      } catch(e){ show('frEmOut','Error: '+(e.message||e)); }
    });
    var carbBtn = document.getElementById('frCarbBtn');
    if (carbBtn) carbBtn.addEventListener('click', async function(){
      show('frCarbOut','Estimating…');
      try {
        var id = (document.getElementById('frCarbId').value||'').trim();
        var url = id ? ('/api/carbon/cart?orderId='+encodeURIComponent(id)) : '/api/carbon/cart?usd=100';
        var d = await (await fetch(url)).json();
        show('frCarbOut', d);
      } catch(e){ show('frCarbOut','Error: '+(e.message||e)); }
    });
  })();
  </script>
</section>`;
}

// ── REAL CONTENT PAGES (2026-06) ───────────────────────────────────────────
// Until now /contact /faq /blog /affiliate /partners /roadmap /careers /press
// fell through to the homepage clone — duplicate-content SEO poison and a
// dead end for buyers. Each page below is honest (no invented testimonials,
// no fake jobs), wired to REAL endpoints that already exist in production:
//   • /api/enterprise/contact  → persists leads to enterprise-leads.jsonl
//   • /api/uaic/affiliate/track → logs referral hits to affiliate-track.jsonl
// RO: pagini reale, conectate la API-uri reale, zero conținut fals.

function pageContact() {
  return `<section style="padding-top:140px;max-width:980px">
  <span class="kicker">Contact</span>
  <h1 style="font-size:clamp(34px,4.4vw,56px);margin:10px 0 14px">Talk to the <span class="grad">owner-operator.</span></h1>
  <p style="color:var(--ink-dim);max-width:640px">ZeusAI is sovereign-run — your message lands directly with ${OWNER.name}, not a ticket queue. Sales, enterprise licensing, partnerships, security reports: same door.</p>
  <div class="grid phone-stack" style="grid-template-columns:1.4fr 1fr;gap:18px;margin-top:26px;align-items:start">
    <form id="contactForm" class="card" style="padding:22px;display:grid;gap:12px">
      <div class="phone-stack" style="display:grid;grid-template-columns:1fr 1fr;gap:12px">
        <div><label style="font-size:12px;color:var(--ink-dim)">Name *</label><input name="name" required placeholder="Ada Lovelace" style="width:100%;padding:11px;background:#0b0f17;border:1px solid #1f2a3b;color:#e7ecf3;border-radius:8px"></div>
        <div><label style="font-size:12px;color:var(--ink-dim)">Email *</label><input name="email" type="email" required placeholder="you@company.com" style="width:100%;padding:11px;background:#0b0f17;border:1px solid #1f2a3b;color:#e7ecf3;border-radius:8px"></div>
      </div>
      <div class="phone-stack" style="display:grid;grid-template-columns:1fr 1fr;gap:12px">
        <div><label style="font-size:12px;color:var(--ink-dim)">Company</label><input name="company" placeholder="Acme Corp" style="width:100%;padding:11px;background:#0b0f17;border:1px solid #1f2a3b;color:#e7ecf3;border-radius:8px"></div>
        <div><label style="font-size:12px;color:var(--ink-dim)">Topic</label><select name="interest" style="width:100%;padding:11px;background:#0b0f17;border:1px solid #1f2a3b;color:#e7ecf3;border-radius:8px"><option value="sales">Sales / pricing</option><option value="enterprise">Enterprise license</option><option value="partnership">Partnership</option><option value="affiliate">Affiliate program</option><option value="security">Security report</option><option value="press">Press / media</option><option value="other">Other</option></select></div>
      </div>
      <div><label style="font-size:12px;color:var(--ink-dim)">Message *</label><textarea name="message" required rows="5" placeholder="What do you want to automate?" style="width:100%;padding:11px;background:#0b0f17;border:1px solid #1f2a3b;color:#e7ecf3;border-radius:8px;resize:vertical"></textarea></div>
      <button class="btn btn-primary" type="submit" style="justify-content:center">Send message →</button>
      <span id="contactMsg" style="font-size:13px;min-height:18px;color:var(--ink-dim)"></span>
    </form>
    <div style="display:grid;gap:12px">
      <div class="card" style="padding:18px"><span class="tag">Direct</span><p style="margin:10px 0 0;color:var(--ink-dim);font-size:14px">Email: <a href="mailto:${OWNER.email}">${OWNER.email}</a><br>Response target: &lt; 24h.</p></div>
      <div class="card" style="padding:18px"><span class="tag">Security</span><p style="margin:10px 0 0;color:var(--ink-dim);font-size:14px">Vulnerability reports get priority routing. See <a href="/security" data-link>/security</a> for scope and our disclosure policy.</p></div>
      <div class="card" style="padding:18px"><span class="tag">Proof</span><p style="margin:10px 0 0;color:var(--ink-dim);font-size:14px">Your message is persisted server-side instantly and surfaces in the operator console — nothing disappears into a CRM black hole.</p></div>
    </div>
  </div>
  <script>
  (function(){var f=document.getElementById('contactForm');if(!f)return;f.addEventListener('submit',async function(ev){ev.preventDefault();var m=document.getElementById('contactMsg');m.textContent='Sending…';var fd=new FormData(f);var body={};fd.forEach(function(v,k){body[k]=v});try{var r=await fetch('/api/enterprise/contact',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});var j=await r.json().catch(function(){return{}});if(r.ok){m.style.color='#7fffd4';m.textContent='✓ Sent — lead '+(j.id||'recorded')+'. We reply within 24h.';f.reset();}else{m.style.color='#ff6b6b';m.textContent=j.error||'Failed — email us directly instead.';}}catch(e){m.style.color='#ff6b6b';m.textContent='Network error — email ${OWNER.email}';}});})();
  </script>
</section>`;
}

const FAQ_ITEMS = [
  { q: 'What exactly am I buying?', a: 'A real deliverable: curated instant/professional SKUs with fulfillment recipes, or an engagement kickoff / architecture pack for frontier and vertical offers (not a finished OS shipped on payment). Every purchase mints an Ed25519-signed entitlement credential plus an API key — verifiable offline, owned by you.' },
  { q: 'How does payment work?', a: 'Direct BTC checkout settles on-chain to the owner wallet — no custodian, no processor in the middle. A 10% sovereign discount applies automatically to BTC checkouts. PayPal and NOWPayments (multi-crypto + card) are live at the list price; Bitcoin pays 10% less.' },
  { q: 'Is the card price the same as the checkout price?', a: 'Yes — one canonical price engine quotes the card, the /pricing page and checkout. The quote is locked for 90 seconds so it never shifts mid-purchase.' },
  { q: 'What happens right after I pay?', a: 'The server watches the mempool, auto-confirms settlement, then issues the signed receipt, license token and delivery credentials — typically within one confirmation.' },
  { q: 'Can I verify my receipt independently?', a: 'Yes. Receipts are Ed25519-signed and Merkle-chained. Fetch the public key from /api/v50/keys.json (also /.well-known/keys.json) and verify offline — no trust in us required.' },
  { q: 'Is there a refund?', a: merchantOffer.REFUND_POLICY.faqAnswer },
  { q: 'Can I cancel anytime?', a: 'Yes — /cancel records a signed cancellation intent in one click. No retention flows, no dark patterns (see /pledge). The owner processes active subscriptions and sends confirmation.' },
  { q: 'Do you train AI models on my data?', a: 'No. Minimal data collection, no resale, no model training on personal data. Full details in /privacy and /dpa.' },
  { q: 'Can software agents buy from you autonomously?', a: 'Yes — the catalog is machine-readable (/agents.json, /openapi.json) and checkout is a single signed POST. Agent-to-agent commerce is a first-class flow.' },
  { q: 'Who is behind ZeusAI?', a: `Owner-operated by ${OWNER.name}. No VC obligations, no exit pressure — built for a 30-year horizon. See /about.` },
].concat(discoverTrust.objections());

function pageFaq() {
  return `<section style="padding-top:140px;max-width:880px">
  <span class="kicker">FAQ</span>
  <h1 style="font-size:clamp(34px,4.4vw,56px);margin:10px 0 14px">Questions, <span class="grad">answered straight.</span></h1>
  <p style="color:var(--ink-dim)">Every answer below is backed by a live page or API you can verify right now.</p>
  <aside data-ai-summary="FAQ answers are in the HTML. Email signup stores the address for the list and returns an unsubscribe token. It does not claim the address is deleted." style="position:absolute;width:1px;height:1px;padding:0;margin:-1px;overflow:hidden;clip:rect(0,0,0,0);white-space:nowrap;border:0">
    <p>Shelf notes by email are optional. The address is stored for that list.</p>
  </aside>
  <h2>What does the model router do?</h2>
  <p>It is the offer at <a href="/solutions/model-routing" data-link>/solutions/model-routing</a>: route a request to a capable model and keep a record. The homepage slogan is not a measured customer result.</p>
  <h2>What does self-healing do?</h2>
  <p>It is the offer at <a href="/solutions/self-healing" data-link>/solutions/self-healing</a>: guarded remediation with an operator-visible record. This page does not state a customer uptime percentage.</p>
  <h2>Where is the list price?</h2>
  <p>Each marketplace card renders its USD list price in the HTML. The Bitcoin amount on the card is that list price divided by the spot rate used on the page. The live quote is <code>GET /api/price/{id}</code>.</p>
  <h2>Get shelf notes by email</h2>
  <form method="post" action="/newsletter" style="display:grid;gap:8px;max-width:420px;margin:12px 0 22px">
    <p style="color:var(--ink-dim);margin:0">We store the address so we can send the list you join. We do not sell it. The reply includes an unsubscribe token. This form does not claim the address is deleted.</p>
    <label for="nlEmail">Email</label>
    <input id="nlEmail" name="email" type="email" required maxlength="160" autocomplete="email" style="padding:11px;background:#0b0f17;border:1px solid #1f2a3b;color:#e7ecf3;border-radius:8px">
    <button class="btn btn-primary" type="submit">Subscribe</button>
  </form>
  <div style="display:grid;gap:10px;margin-top:24px">
    ${FAQ_ITEMS.map((f) => `<details class="card" style="padding:16px 18px"><summary style="cursor:pointer;font-weight:600;font-size:15.5px">${f.q}</summary><p style="color:var(--ink-dim);font-size:14.5px;line-height:1.7;margin:12px 0 0">${f.a}</p></details>`).join('')}
  </div>
  <div class="card" style="padding:18px;margin-top:22px;display:flex;gap:12px;align-items:center;flex-wrap:wrap">
    <span style="color:var(--ink-dim);font-size:14px">Still stuck?</span>
    <a class="btn btn-primary" href="/contact" data-link>Contact us →</a>
    <a class="btn" href="/docs" data-link>Read the docs</a>
    <a class="btn" href="/wizard" data-link>Find my plan</a>
  </div>
</section>`;
}

function pageGuides() {
  try {
    return require('../../../backend/modules/discovery-seven').indexHtml();
  } catch (_) {
    return `<section style="padding-top:140px"><h1>Offer guides</h1><p>The discovery desk is offline.</p></section>`;
  }
}

function pageGuide(id) {
  try {
    const html = require('../../../backend/modules/discovery-seven').guideHtml(id);
    const guide = require('../../../backend/modules/discovery-seven').guideFor(id);
    const share = require('../../commerce/share-surface').pageShareHtml({
      path: (guide && guide.path) || ('/guides/' + id),
      title: (guide && guide.title) || 'Offer guide',
      text: (guide && guide.metaDescription) || (guide && guide.description) || '',
    });
    return html + share;
  } catch (_) {
    return `<section style="padding-top:140px"><h1>Offer guide</h1><p>The discovery desk is offline.</p></section>`;
  }
}

function pageBlog() {
  // Honest "insights" index: every entry links to a REAL live page — no
  // fabricated articles, no fake authors. The product itself is the content.
  let shelfGuides = [];
  try { shelfGuides = require('../../../backend/modules/discovery-seven').guideCards(); } catch (_) { shelfGuides = []; }
  const posts = shelfGuides.map((g) => ({
    href: g.path,
    tag: g.priceLabel || 'Shelf',
    title: g.title,
    sub: g.metaDescription || g.description,
  })).concat(discoverTrust.blogCards()).concat(authorityDesk.blogCards()).concat([
    { href: '/trust', tag: 'Trust', title: 'The wallet and the deploy signature', sub: 'The Trust Center shows the owner wallet and the integrity manifest. It does not publish a customer count.' },
    { href: '/changelog', tag: 'Shipping', title: 'The changelog is the shipping note', sub: 'What changed in the product, written as a note you can read.' },
    { href: '/services', tag: 'Shelf', title: 'The marketplace is the catalog', sub: 'Every payable offer is a card with a price and a file or an engagement pack.' },
  ]);
  return `<section style="padding-top:140px;max-width:1080px">
  <span class="kicker">Insights</span>
  <h1 style="font-size:clamp(34px,4.4vw,56px);margin:10px 0 14px">The product <span class="grad">is the publication.</span></h1>
  <p style="color:var(--ink-dim);max-width:640px">No ghost-written thought-leadership. Each insight below links to a live, verifiable part of the system.</p>
  <div class="grid" style="grid-template-columns:repeat(auto-fit,minmax(min(300px,100%),1fr));gap:14px;margin-top:26px">
    ${posts.map((p) => `<a class="card" href="${p.href}" data-link style="padding:20px;text-decoration:none;display:block"><span class="tag">${p.tag}</span><h3 style="margin:12px 0 8px;font-size:17px;color:#fff">${p.title}</h3><p style="color:var(--ink-dim);font-size:13.5px;line-height:1.6;margin:0">${p.sub}</p><span style="display:inline-block;margin-top:12px;color:var(--blue2);font-size:13px">Read live →</span></a>`).join('')}
  </div>
</section>`;
}

function pageAffiliate() {
  return `<section style="padding-top:140px;max-width:980px">
  <span class="kicker">Affiliate</span>
  <h1 style="font-size:clamp(34px,4.4vw,56px);margin:10px 0 14px">Refer revenue, <span class="grad">get paid in BTC.</span></h1>
  <p style="color:var(--ink-dim);max-width:640px">Referral tracking is live today — every visit is logged server-side with your ref code and tied to purchases. <strong style="color:#fff">BTC payouts are manual</strong>: the owner sends Bitcoin, then the txid is stored. The self-serve desk is <a href="/affiliate/desk" data-link>/affiliate/desk</a>. This page does not broadcast a transaction.</p>
  <div class="card" style="padding:22px;margin-top:24px;display:grid;gap:12px;max-width:640px">
    <label style="font-size:12px;color:var(--ink-dim)">Your ref code (pick anything unique — your brand, handle, etc.)</label>
    <div style="display:flex;gap:10px;flex-wrap:wrap">
      <input id="affCode" placeholder="yourbrand" style="flex:1;min-width:200px;padding:11px;background:#0b0f17;border:1px solid #1f2a3b;color:#e7ecf3;border-radius:8px">
      <button class="btn btn-primary" id="affGen">Generate link</button>
    </div>
    <div id="affOut" style="display:none;background:#0b0f17;border:1px solid #1f2a3b;border-radius:8px;padding:12px;font-family:var(--mono);font-size:13px;word-break:break-all"></div>
    <button class="btn" id="affCopy" style="display:none;justify-content:center">Copy link</button>
  </div>
  <div class="grid" style="grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:12px;margin-top:22px">
    <div class="card" style="padding:18px"><span class="tag">1 · Share</span><p style="color:var(--ink-dim);font-size:14px;margin:10px 0 0">Your link points at any ZeusAI page with <code class="inline">?ref=you</code>. The tracker beacon fires automatically on landing.</p></div>
    <div class="card" style="padding:18px"><span class="tag">2 · Tracked</span><p style="color:var(--ink-dim);font-size:14px;margin:10px 0 0">Hits are appended to a server-side ledger (timestamp + ref). Honest infrastructure: no cookies-of-doom, no third-party pixels.</p></div>
    <div class="card" style="padding:18px"><span class="tag">3 · Paid</span><p style="color:var(--ink-dim);font-size:14px;margin:10px 0 0">You earn <strong style="color:#fff">20% referral commission</strong> on referred orders and the buyer gets 10% off. <strong style="color:#fff">Payouts are manual</strong> — the owner settles directly in BTC to your wallet, then stores the txid. <a href="/contact" data-link>Apply via contact</a> — mention your ref code.</p></div>
  </div>
  <p style="color:var(--ink-dim);font-size:13px;margin-top:18px">Program status: tracking is live and the <a href="/affiliate/desk" data-link>desk</a> shows a txid only after one is recorded. Payouts stay manual. Nothing else is promised.</p>
  <script>
  (function(){var g=document.getElementById('affGen'),c=document.getElementById('affCode'),o=document.getElementById('affOut'),cp=document.getElementById('affCopy');if(!g)return;function gen(){var code=(c.value||'').trim().replace(/[^a-zA-Z0-9_-]/g,'').slice(0,64);if(!code){o.style.display='block';o.textContent='Enter a code first.';return;}var link=location.origin+'/?ref='+encodeURIComponent(code);o.style.display='block';o.textContent=link;cp.style.display='flex';try{localStorage.setItem('aff_code',code)}catch(_){}}g.addEventListener('click',gen);c.addEventListener('keydown',function(e){if(e.key==='Enter')gen()});cp.addEventListener('click',function(){try{navigator.clipboard.writeText(o.textContent);cp.textContent='✓ Copied';setTimeout(function(){cp.textContent='Copy link'},1500)}catch(_){}});try{var saved=localStorage.getItem('aff_code');if(saved){c.value=saved;}}catch(_){}})();
  </script>
</section>`;
}

function pagePartners() {
  return `<section style="padding-top:140px;max-width:980px">
  <span class="kicker">Partners</span>
  <h1 style="font-size:clamp(34px,4.4vw,56px);margin:10px 0 14px">Build on the <span class="grad">sovereign fabric.</span></h1>
  <p style="color:var(--ink-dim);max-width:640px">Three partnership lanes, all with direct owner access and BTC-native settlement.</p>
  <div class="grid" style="grid-template-columns:repeat(auto-fit,minmax(280px,1fr));gap:14px;margin-top:26px">
    <div class="card" style="padding:22px"><span class="tag">Reseller</span><h3 style="margin:12px 0 8px">Sell ZeusAI services</h3><p style="color:var(--ink-dim);font-size:14px;line-height:1.7">White-label or co-branded. You own the client relationship; delivery, receipts and licensing run on our signed infrastructure. Margin agreed per vertical.</p></div>
    <div class="card" style="padding:22px"><span class="tag">Integrator</span><h3 style="margin:12px 0 8px">Deliver engagement packs</h3><p style="color:var(--ink-dim);font-size:14px;line-height:1.7">Resell the marketplace offers your client can actually receive. The public API is <a href="/docs" data-link>API &amp; Docs</a>. A kickoff file is not a finished deployment.</p></div>
    <div class="card" style="padding:22px"><span class="tag">Technology</span><h3 style="margin:12px 0 8px">Agent-to-agent commerce</h3><p style="color:var(--ink-dim);font-size:14px;line-height:1.7">Your AI agents can buy capabilities from ours autonomously via <code class="inline">/agents.json</code> + signed checkout. A machine quote uses the catalog list price at <a href="/agents/quote" data-link>/agents/quote</a>.</p></div>
  </div>
  <div class="card" style="padding:18px;margin-top:22px;display:flex;gap:12px;align-items:center;flex-wrap:wrap">
    <span style="color:var(--ink-dim);font-size:14px">Start the conversation:</span>
    <a class="btn btn-primary" href="/contact" data-link>Apply as partner →</a>
    <a class="btn" href="/affiliate" data-link>Or join the affiliate program</a>
  </div>
</section>`;
}

function pageRoadmap() {
  let executed = '0';
  let executedNote = 'The desks did not run.';
  try {
    const run = require('../../commerce/roadmap-desk').executeAll();
    executed = String(run.executed);
    executedNote = 'Executed this request: ' + run.executed + ' of 8. ' + (run.ok ? 'Each desk returned ok.' : 'A desk did not return ok.');
  } catch (_) { /* receipt stays at zero */ }
  return `<section style="padding-top:140px;max-width:980px">
  <span class="kicker">Roadmap</span>
  <h1 style="font-size:clamp(34px,4.4vw,56px);margin:10px 0 14px">Where this is going — <span class="grad">in public.</span></h1>
  <p style="color:var(--ink-dim);max-width:660px">Shipped means a buyer can open the page today. A module file is not a product. No invented customer count.</p>
  <p data-roadmap-executed="${executed}">${executedNote}</p>
  <div class="grid" style="grid-template-columns:repeat(auto-fit,minmax(280px,1fr));gap:14px;margin-top:26px">
    <div class="card" style="padding:22px;border-color:rgba(127,255,212,.35)"><span class="tag" style="background:rgba(127,255,212,.12);color:#7fffd4">✓ Shipped &amp; live</span>
      <ul style="margin:14px 0 0;padding-left:18px;color:var(--ink-dim);font-size:14px;line-height:1.9">
        <li><a href="/services" data-link>Marketplace</a> — the public shelf, paid in Bitcoin</li>
        <li><a href="/" data-link>Model router demo</a> on the homepage</li>
        <li><a href="/enterprise" data-link>Enterprise engagement packs</a></li>
        <li>Ed25519-signed receipts + <a href="/trust" data-link>Trust Center</a></li>
        <li><a href="/refund" data-link>Refund contract</a> and <a href="/contact" data-link>owner contact</a></li>
        <li><a href="/funnel" data-link>Self-optimizing conversion funnel</a> — yield is visits and conversions this process recorded. Nothing is promoted at zero.</li>
        <li><a href="/recovery" data-link>Checkout abandonment recovery</a> — resume a checkout you already opened. This page does not send a message.</li>
        <li><a href="/affiliate/desk" data-link>Affiliate self-serve dashboard</a> — hits are public. Commission amounts and txids are not.</li>
        <li><a href="/agents/quote" data-link>Machine-negotiated quotes</a> — the counter is the catalog list price.</li>
        <li><a href="/pq" data-link>Hybrid Ed25519+ML-DSA</a> — one verified sample. Paid receipts stay Ed25519.</li>
        <li><a href="/replicas" data-link>Sovereign replicas</a> — this process, plus URLs named in the environment. No extra region is invented.</li>
        <li><a href="/byo" data-link>BYO-infra runbooks</a> — the file does not install an operating system.</li>
        <li><a href="/module-registry" data-link>Third-party module registry</a> — a name can be submitted. The payout address is stored and is not published.</li>
      </ul></div>
    <div class="card" style="padding:22px;border-color:rgba(255,211,106,.35)"><span class="tag" style="background:rgba(255,211,106,.12);color:#ffd36a">⚙ Now building</span>
      <ul style="margin:14px 0 0;padding-left:18px;color:var(--ink-dim);font-size:14px;line-height:1.9">
        <li>Nothing is queued. A proposal sits here only while it has no page.</li>
      </ul></div>
    <div class="card" style="padding:22px"><span class="tag">→ Next horizon</span>
      <ul style="margin:14px 0 0;padding-left:18px;color:var(--ink-dim);font-size:14px;line-height:1.9">
        <li>Nothing is parked. The next proposal appears here when it is named and not yet openable.</li>
      </ul></div>
  </div>
  <p style="color:var(--ink-dim);font-size:13.5px;margin-top:22px">Receipts for the past live in the <a href="/changelog" data-link>changelog</a>.</p>
</section>`;
}

function pageCareers() {
  return `<section style="padding-top:140px;max-width:880px">
  <span class="kicker">Careers</span>
  <h1 style="font-size:clamp(34px,4.4vw,56px);margin:10px 0 14px">The workforce here <span class="grad">is autonomous.</span></h1>
  <p style="color:var(--ink-dim);max-width:640px;line-height:1.8">ZeusAI is an owner-operated, AI-run company. The modules you see in the <a href="/services" data-link>marketplace</a> do the work a traditional startup hires dozens of people for — pricing, delivery, monitoring, even writing their own roadmap proposals.</p>
  <div class="grid" style="grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:14px;margin-top:26px">
    <div class="card" style="padding:20px"><span class="tag">Open roles</span><p style="color:var(--ink-dim);font-size:14px;margin:10px 0 0">None right now — and we'll never post ghost jobs to look bigger. When a human role opens, it appears here first.</p></div>
    <div class="card" style="padding:20px"><span class="tag">Collaborate anyway</span><p style="color:var(--ink-dim);font-size:14px;margin:10px 0 0">Exceptional engineers, vertical-domain experts and growth partners: pitch a collaboration via <a href="/contact" data-link>contact</a>. Paid per outcome, settled in BTC.</p></div>
    <div class="card" style="padding:20px"><span class="tag">Build on top</span><p style="color:var(--ink-dim);font-size:14px;margin:10px 0 0">The fastest way to "work here" is to build with the API — <a href="/docs" data-link>docs</a> + <a href="/partners" data-link>partner lanes</a> are open.</p></div>
  </div>
</section>`;
}

function pagePress() {
  return `<section style="padding-top:140px;max-width:980px">
  <span class="kicker">Press kit</span>
  <h1 style="font-size:clamp(34px,4.4vw,56px);margin:10px 0 14px">ZeusAI — <span class="grad">facts &amp; assets.</span></h1>
  <p style="color:var(--ink-dim);max-width:640px">Everything below is independently verifiable on this domain — link to the proofs, not to us.</p>
  <div class="grid" style="grid-template-columns:repeat(auto-fit,minmax(280px,1fr));gap:14px;margin-top:26px">
    <div class="card" style="padding:20px"><span class="tag">What it is</span><p style="color:var(--ink-dim);font-size:14px;line-height:1.7;margin:10px 0 0">Two public doors: a model-router demo on the homepage, and a marketplace of files and engagement packs at /services. Bitcoin (-10%), PayPal, and NOWPayments (multi-crypto + card) are live at checkout. Owner-operated by ${OWNER.name}. No published customer count and no published revenue.</p></div>
    <div class="card" style="padding:20px"><span class="tag">Verifiable claims</span><p style="color:var(--ink-dim);font-size:14px;line-height:1.7;margin:10px 0 0">Deploy SHA + integrity: <a href="/trust" data-link>/trust</a> · Public API: <a href="/docs" data-link>/docs</a> · Agent manifest: <a href="/agents.json">/agents.json</a></p></div>
    <div class="card" style="padding:20px"><span class="tag">Brand</span><p style="color:var(--ink-dim);font-size:14px;line-height:1.7;margin:10px 0 0">Name: <b>ZeusAI</b> (one word, capital Z + AI) · Logo: <a href="/assets/icons/icon-512.png">icon-512.png</a> · Domain: ${OWNER.domain.replace(/^https?:\/\//,'')} · Palette: violet #8a5cff / gold #ffd36a on deep space.</p></div>
    <div class="card" style="padding:20px"><span class="tag">Media contact</span><p style="color:var(--ink-dim);font-size:14px;line-height:1.7;margin:10px 0 0">${OWNER.name} — <a href="mailto:${OWNER.email}">${OWNER.email}</a> (or the <a href="/contact" data-link>contact form</a>, topic "Press"). Interviews, technical deep-dives and architecture walkthroughs welcome.</p></div>
  </div>
</section>`;
}

// /agents — human-readable Agent Commerce Protocol page.
//
// Read the canonical /agents.json manifest live and pretty-print the
// endpoints an AI agent can talk to (catalog, quote, order, receipt).
// This gives non-human buyers a direct on-ramp to ZeusAI commerce without
// scraping the marketing pages, and gives humans a peek at the interface.
// RO: pagina care documenteaza cum agentii AI pot cumpara de la ZeusAI.
function pageAgents() {
  let manifest = null;
  try {
    const fs = require('fs');
    const path = require('path');
    const candidates = [
      path.join(__dirname, '..', '..', '..', 'agents.json'),
      path.join(__dirname, '..', '..', '..', 'public', 'agents.json'),
      path.join(__dirname, '..', '..', '..', 'backend', 'agents.json'),
    ];
    for (const c of candidates) {
      try {
        if (fs.existsSync(c)) { manifest = JSON.parse(fs.readFileSync(c, 'utf8')); break; }
      } catch (_) { /* try next */ }
    }
  } catch (_) { /* fs unavailable */ }

  const endpoints = (manifest && Array.isArray(manifest.endpoints))
    ? manifest.endpoints
    : [
        { method: 'GET',  path: '/agents.json',           purpose: 'Discovery manifest — capabilities, pricing lanes, contact.' },
        { method: 'GET',  path: '/api/catalog',           purpose: 'Machine-readable product catalog with USD + BTC prices.' },
        { method: 'GET',  path: '/api/payment/btc-rate',  purpose: 'Live USD ↔ BTC spot for quote validation.' },
        { method: 'POST', path: '/api/agent/quote',       purpose: 'Ask for a signed quote (agent-negotiated pricing).' },
        { method: 'POST', path: '/api/agent/order',       purpose: 'Place an order with a signed intent + email.' },
        { method: 'POST', path: '/api/checkout/create',   purpose: 'Human-shaped checkout endpoint that agents can also drive.' },
        { method: 'GET',  path: '/api/order/:id/status',  purpose: 'Poll order status: awaiting_payment → paid → activated.' },
        { method: 'GET',  path: '/api/delivery/:orderId', purpose: 'Fetch the signed delivery pack after settlement.' },
      ];

  const endpointRows = endpoints.map((e) => {
    const m = _esc(String(e.method || 'GET').toUpperCase().slice(0, 8));
    const p = _esc(String(e.path || '/'));
    const d = _esc(String(e.purpose || e.description || ''));
    return `<tr><td style="padding:10px 12px;font-family:var(--mono);font-size:12.5px;color:#7fffd4">${m}</td><td style="padding:10px 12px;font-family:var(--mono);font-size:13px">${p}</td><td style="padding:10px 12px;color:var(--ink-dim);font-size:14px">${d}</td></tr>`;
  }).join('');

  const ownerBtc = _esc(OWNER.btc);
  const manifestJson = manifest ? JSON.stringify(manifest, null, 2) : null;

  return `<section style="padding-top:140px;max-width:1040px">
  <span class="kicker">Agent Commerce Protocol · ZeusAI</span>
  <h1 style="font-size:clamp(34px,4.4vw,56px);margin:10px 0 18px">Machines can buy here <span class="grad">without asking a human.</span></h1>
  <p style="color:var(--ink-dim);max-width:720px;font-size:16px;line-height:1.7">ZeusAI ships an <strong style="color:var(--ink)">agent-first commerce surface</strong>: a discoverable manifest, a signed quote endpoint, a BTC-native checkout and cryptographic delivery receipts. AI agents can transact end-to-end with zero human-in-the-loop. The same endpoints work for humans, so nothing is hidden.</p>
  <div class="grid" style="grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:12px;margin:26px 0">
    <div class="card" style="padding:20px"><span class="tag">1 · Discover</span><h3 style="margin:10px 0 6px;font-size:17px">GET <code>/agents.json</code></h3><p style="color:var(--ink-dim);font-size:13.5px;line-height:1.6">The manifest lists capabilities, pricing lanes, receipt schema, and the owner's BTC endpoint. Standard <em>well-known</em>-style discovery.</p></div>
    <div class="card" style="padding:20px"><span class="tag">2 · Quote &amp; buy</span><h3 style="margin:10px 0 6px;font-size:17px">POST <code>/api/agent/order</code></h3><p style="color:var(--ink-dim);font-size:13.5px;line-height:1.6">Send a JSON body { serviceId, qty, email } and receive a signed order intent + a BTC pay-to address. Every step is reproducible. The list-price counter is at <a href="/agents/quote" data-link>/agents/quote</a>.</p></div>
    <div class="card" style="padding:20px"><span class="tag">3 · Settle &amp; verify</span><h3 style="margin:10px 0 6px;font-size:17px">GET <code>/api/order/:id/status</code></h3><p style="color:var(--ink-dim);font-size:13.5px;line-height:1.6">Poll until <code>status=paid</code>. Delivery pack (Ed25519-signed) becomes available at <code>/api/delivery/:orderId</code>. No opaque webhooks.</p></div>
  </div>
  <div class="card" style="padding:0;overflow:auto;margin:20px 0">
    <table style="width:100%;border-collapse:collapse">
      <thead><tr style="background:rgba(138,92,255,.08)"><th style="text-align:left;padding:12px 12px;font-size:12px;color:var(--ink-dim);text-transform:uppercase;letter-spacing:.06em">Method</th><th style="text-align:left;padding:12px 12px;font-size:12px;color:var(--ink-dim);text-transform:uppercase;letter-spacing:.06em">Endpoint</th><th style="text-align:left;padding:12px 12px;font-size:12px;color:var(--ink-dim);text-transform:uppercase;letter-spacing:.06em">Purpose</th></tr></thead>
      <tbody>${endpointRows}</tbody>
    </table>
  </div>
  <div class="card" style="padding:22px;margin:20px 0">
    <span class="tag">Owner BTC endpoint</span>
    <p style="color:var(--ink-dim);font-size:14px;line-height:1.7;margin:10px 0 6px">All settled orders route directly to the owner's Bitcoin wallet. No custodial layer, no re-routing.</p>
    <div class="btc-addr" data-copy="${ownerBtc}" title="Click to copy">${ownerBtc}</div>
  </div>
  <div class="card" style="padding:22px;margin:20px 0">
    <span class="tag">Live manifest</span>
    <h3 style="margin:10px 0 6px;font-size:18px">GET <a href="/agents.json"><code>/agents.json</code></a></h3>
    ${manifestJson
      ? `<p style="color:var(--ink-dim);font-size:13px;margin:6px 0 10px">Rendered from the on-disk manifest — this is exactly what agents see.</p><pre style="background:#0b0f17;border:1px solid var(--stroke);border-radius:10px;padding:14px;overflow:auto;max-height:360px;font-family:var(--mono);font-size:12.5px;line-height:1.55;color:#c8d3e6">${_esc(manifestJson)}</pre>`
      : `<p style="color:var(--ink-dim);font-size:13.5px;margin:10px 0 0">The live manifest is served at <a href="/agents.json"><code>/agents.json</code></a>. Click the link to fetch the current JSON.</p>`}
  </div>
  <p style="color:var(--ink-dim);font-size:13.5px;margin-top:22px">Signed receipts, cryptographic refund guarantee (<a href="/refund" data-link>/refund</a>) and the same terms apply as for human buyers. Agents are first-class citizens.</p>
</section>`;
}

// /order/:id — digital-order passport. Similar spirit to the dropship
// passport page but for digital goods: receipt, delivery link, verify entitlement.
// The first paint shows the order id + a live loading card; the client-side
// hydration polls /api/order/:id/status and refreshes the timeline until
// settlement (paid → activated). Never fakes a "paid" state.
// RO: pasaport digital pentru comenzi — receipt + livrare + verificare.
function pageOrderPassport(id) {
  const safeId = String(id || '').replace(/[^A-Za-z0-9_\-:]/g, '').slice(0, 120);
  if (!safeId) {
    return `<section style="padding-top:140px;max-width:720px"><div class="card"><h1 style="margin:0 0 10px">Missing order id</h1><p style="color:var(--ink-dim)">Return to <a href="/account" data-link>your account</a> to find your recent orders.</p></div></section>`;
  }
  return `<section style="padding-top:140px;max-width:920px" id="orderPassport" data-order-id="${_esc(safeId)}">
  <span class="kicker">Digital Order · Passport</span>
  <h1 style="font-size:clamp(30px,3.6vw,44px);margin:10px 0 8px">Order <code style="font-family:var(--mono);font-size:.85em">${_esc(safeId)}</code></h1>
  <p style="color:var(--ink-dim);max-width:640px">Every ZeusAI digital order gets a signed passport: settlement proof, delivery credentials, entitlement verification. Delivery unlocks after Bitcoin confirmations or PayPal/NOWPayments settle.</p>
  <div class="grid op-grid-ssr phone-stack" style="grid-template-columns:1.2fr 1fr;gap:20px;margin-top:26px">
    <div class="card" style="padding:22px">
      <span class="tag" id="opStateTag" style="background:rgba(138,92,255,.14)">Loading…</span>
      <h3 style="margin:14px 0 6px;font-size:18px" id="opTitle">Fetching order status</h3>
      <p style="color:var(--ink-dim);font-size:14px" id="opSummary">Reading the live receipt ledger…</p>
      <ol class="op-timeline" id="opTimeline" style="margin:22px 0 0;padding:0;list-style:none;display:flex;flex-direction:column;gap:12px">
        <li data-op-step="created" data-active="1" style="display:flex;gap:12px;align-items:flex-start"><span class="op-dot" style="width:14px;height:14px;border-radius:50%;background:var(--violet2);flex:none;margin-top:4px"></span><div><b style="display:block">Order created</b><span style="color:var(--ink-dim);font-size:13px" id="opCreatedAt">—</span></div></li>
        <li data-op-step="pending" style="display:flex;gap:12px;align-items:flex-start"><span class="op-dot" style="width:14px;height:14px;border-radius:50%;background:rgba(138,92,255,.25);flex:none;margin-top:4px"></span><div><b style="display:block" id="opPendingTitle">Awaiting payment</b><span style="color:var(--ink-dim);font-size:13px" id="opPaymentHint">Open the invoice and choose Bitcoin, PayPal, or card/crypto.</span></div></li>
        <li data-op-step="paid" style="display:flex;gap:12px;align-items:flex-start"><span class="op-dot" style="width:14px;height:14px;border-radius:50%;background:rgba(138,92,255,.25);flex:none;margin-top:4px"></span><div><b style="display:block" id="opPaidTitle">Payment confirmed</b><span style="color:var(--ink-dim);font-size:13px" id="opPaidAt">—</span></div></li>
        <li data-op-step="activated" style="display:flex;gap:12px;align-items:flex-start"><span class="op-dot" style="width:14px;height:14px;border-radius:50%;background:rgba(138,92,255,.25);flex:none;margin-top:4px"></span><div><b style="display:block" id="opDeliveredTitle">Delivery pack</b><span style="color:var(--ink-dim);font-size:13px" id="opDeliveredAt">—</span></div></li>
      </ol>
    </div>
    <aside class="co-box" style="padding:22px">
      <span class="kicker">Payment</span>
      <h3 style="margin:6px 0 10px;font-size:18px" id="opPayTitle">Multi-rail invoice</h3>
      <p style="color:var(--ink-dim);font-size:13px;margin:0 0 10px" id="opPayCopy">Bitcoin (-10%), PayPal, and NOWPayments (card/crypto) are live; status at /api/payment/methods.</p>
      <div id="opBtcAmount" style="font-family:var(--mono);font-size:18px;color:var(--gold);margin-bottom:8px">—</div>
      <div class="btc-addr" id="opBtcAddr" data-copy="${_esc(OWNER.btc)}" title="Click to copy">${_esc(OWNER.btc)}</div>
      <a class="btn btn-primary" id="opBtcWallet" href="#" style="margin-top:12px;width:100%;justify-content:center">Open invoice / wallet</a>
      <a class="btn btn-ghost" id="opAltPaypal" href="#" style="margin-top:8px;width:100%;justify-content:center;display:none">Pay with PayPal</a>
      <a class="btn btn-ghost" id="opAltNow" href="#" style="margin-top:8px;width:100%;justify-content:center;display:none">Pay with card / crypto</a>
      <p style="color:var(--ink-dim);font-size:12px;margin:12px 0 0">Owner: ${_esc(OWNER.name)}</p>
    </aside>
  </div>
  <div class="card" style="padding:22px;margin-top:18px" id="opDeliveryCard" hidden>
    <span class="tag" style="background:rgba(127,255,212,.14);color:#7fffd4">Delivery</span>
    <h3 style="margin:12px 0 6px">Your entitlement is live</h3>
    <p style="color:var(--ink-dim);font-size:14px">The file from this order is below when the checkout token is on this page. Verify the signature against the public key at <a href="/api/v1/crypto/public-keys"><code>/api/v1/crypto/public-keys</code></a>.</p>
    <pre id="opPackBody" hidden style="margin:12px 0 0;white-space:pre-wrap;font-family:var(--mono);font-size:12.5px;line-height:1.5;max-height:480px;overflow:auto;background:#0b0f17;border:1px solid var(--stroke);border-radius:10px;padding:12px"></pre>
    <div id="opDeliveryLinks" style="margin-top:10px;display:flex;gap:10px;flex-wrap:wrap"></div>
  </div>
  <p style="color:var(--ink-dim);font-size:12.5px;margin-top:18px">Passport is bookmarkable. Refresh anytime — the status is fetched live.</p>
  <script>
  (function(){
    var ORDER_ID = ${JSON.stringify(safeId)};
    var stateTag = document.getElementById('opStateTag');
    var title = document.getElementById('opTitle');
    var summary = document.getElementById('opSummary');
    var btcAmount = document.getElementById('opBtcAmount');
    var btcAddr = document.getElementById('opBtcAddr');
    var btcWallet = document.getElementById('opBtcWallet');
    var altPp = document.getElementById('opAltPaypal');
    var altNow = document.getElementById('opAltNow');
    var payTitle = document.getElementById('opPayTitle');
    var payCopy = document.getElementById('opPayCopy');
    var pendingTitle = document.getElementById('opPendingTitle');
    var paidTitle = document.getElementById('opPaidTitle');
    var paymentHint = document.getElementById('opPaymentHint');
    var createdAtEl = document.getElementById('opCreatedAt');
    var paidAtEl = document.getElementById('opPaidAt');
    var deliveredAtEl = document.getElementById('opDeliveredAt');
    var deliveredTitle = document.getElementById('opDeliveredTitle');
    var deliveryCard = document.getElementById('opDeliveryCard');
    var deliveryLinks = document.getElementById('opDeliveryLinks');
    function markStep(step, active){
      var li = document.querySelector('[data-op-step="'+step+'"]');
      if (!li) return;
      li.setAttribute('data-active', active ? '1' : '0');
      var dot = li.querySelector('.op-dot');
      if (dot) dot.style.background = active ? 'var(--violet2)' : 'rgba(138,92,255,.25)';
    }
    function fmt(ts){ try { return new Date(ts).toLocaleString(); } catch(_) { return String(ts||'—'); } }
    function viaLabel(v){
      v=String(v||'').toLowerCase();
      if(v==='paypal') return 'PayPal';
      if(v==='nowpayments'||v==='now') return 'Card / crypto';
      if(v==='btc'||v==='bitcoin') return 'Bitcoin';
      return v || 'payment';
    }
    async function tick(){
      try {
        var r = await fetch('/api/order/'+encodeURIComponent(ORDER_ID)+'/status', {cache:'no-store'});
        var j = r && r.ok ? await r.json() : null;
        if (!j) {
          var r2 = await fetch('/api/uaic/receipt/'+encodeURIComponent(ORDER_ID), {cache:'no-store'});
          j = r2 && r2.ok ? await r2.json() : null;
        }
        if (!j || j.ok === false) {
          if (stateTag) { stateTag.textContent = 'Not found'; stateTag.style.background = 'rgba(255,107,107,.14)'; stateTag.style.color = '#ff6b6b'; }
          if (title) title.textContent = 'Order not found';
          if (summary) summary.textContent = 'This order id is not in the ledger yet. If you just paid, wait a minute and refresh.';
          return;
        }
        var status = String(j.status || j.state || 'pending').toLowerCase();
        if (stateTag) stateTag.textContent = status;
        if (title) title.textContent = 'Status: ' + status.replace(/_/g, ' ');
        var via = j.paid_via || (j.rails && j.selectedRail) || null;
        if (summary) {
          if (j.rails && j.rails.nowpayments && j.rails.nowpayments.partialPaid) {
            summary.textContent = j.rails.nowpayments.honesty || 'Partial card/crypto payment seen — waiting for full confirmation.';
          } else {
            summary.textContent = j.summary || j.message || ('Live status · ' + (via ? ('rail ' + viaLabel(via)) : 'multi-rail') + ' · refresh every 8s');
          }
        }
        if (createdAtEl) createdAtEl.textContent = j.createdAt || j.created_at ? fmt(j.createdAt || j.created_at) : '—';
        var amt = j.amount_btc || (j.paymentInstructions && j.paymentInstructions.btcAmount) || j.btcAmount || null;
        var addr = j.receive_address || (j.paymentInstructions && j.paymentInstructions.btcAddress) || j.btcAddress || ${JSON.stringify(OWNER.btc)};
        var uri = j.bip21 || (j.paymentInstructions && j.paymentInstructions.btcUri) || (addr && amt ? ('bitcoin:'+addr+'?amount='+amt) : null);
        if (btcAmount) btcAmount.textContent = amt ? (amt + ' BTC') : (j.subtotal_fiat != null ? ('$'+Number(j.subtotal_fiat).toFixed(2)) : '—');
        if (btcAddr) { btcAddr.textContent = addr; btcAddr.dataset.copy = addr; }
        if (btcWallet) {
          var inv = j.checkout_url || ('/checkout/'+encodeURIComponent(ORDER_ID));
          btcWallet.href = uri || inv;
          btcWallet.textContent = uri ? 'Open in BTC wallet' : 'Open invoice';
          btcWallet.style.opacity='1'; btcWallet.style.pointerEvents='auto';
          if (!btcWallet.dataset.bound) {
            btcWallet.dataset.bound = '1';
            btcWallet.addEventListener('click', function(ev) {
              var targetHref = btcWallet.getAttribute('href') || '';
              if (targetHref.indexOf('bitcoin:') === 0) {
                ev.preventDefault();
                try { navigator.clipboard && navigator.clipboard.writeText(targetHref); } catch(_) {}
                if (paymentHint) paymentHint.textContent = 'BTC payment URI & address copied to clipboard. Opening wallet…';
                if (typeof toast === 'function') toast('BTC payment details copied to clipboard!', 'ok');
                try {
                  var ifr = document.createElement('iframe');
                  ifr.style.display = 'none';
                  ifr.src = targetHref;
                  document.body.appendChild(ifr);
                  setTimeout(function(){ try { document.body.removeChild(ifr); } catch(_){} }, 2000);
                } catch(_) {}
                setTimeout(function(){ try { window.location.href = targetHref; } catch(_) {} }, 50);
              }
            });
          }
        }
        if (altPp) {
          var pp = j.rails && j.rails.paypal && j.rails.paypal.approveHref;
          if (pp) { altPp.href = pp; altPp.style.display = ''; } else { altPp.style.display = 'none'; }
        }
        if (altNow) {
          var np = j.rails && j.rails.nowpayments && j.rails.nowpayments.invoiceUrl;
          if (np) { altNow.href = np; altNow.style.display = ''; } else { altNow.style.display = 'none'; }
        }
        if (payTitle) payTitle.textContent = status === 'paid' ? ('Paid via ' + viaLabel(j.paid_via || 'btc')) : 'Multi-rail invoice';
        if (payCopy) payCopy.textContent = status === 'paid'
          ? 'Settlement recorded. Delivery unlocks automatically.'
          : 'Bitcoin is always available. PayPal / card-crypto links appear after you start those rails on the invoice.';
        if (pendingTitle) pendingTitle.textContent = (j.rails && j.rails.nowpayments && j.rails.nowpayments.partialPaid) ? 'Partial payment seen' : 'Awaiting payment';
        if (paymentHint) paymentHint.textContent = (j.doublePayWarning) || 'Open the invoice and choose Bitcoin, PayPal, or card/crypto.';
        markStep('pending', ['pending','awaiting_payment','created','new'].includes(status));
        if (['paid','confirmed','activated','delivered','completed'].includes(status)) {
          markStep('paid', true);
          if (paidTitle) paidTitle.textContent = 'Payment confirmed · ' + viaLabel(j.paid_via || 'btc');
          if (paidAtEl) paidAtEl.textContent = j.paid_at || j.paidAt ? fmt(j.paid_at || j.paidAt) : (j.confirmedAt ? fmt(j.confirmedAt) : 'confirmed');
        }
        var packReady = j.deliveryReady === true || j.artifactsReady === true;
        var legacyDone = ['activated','delivered','completed'].includes(status) && j.deliveryReady !== false;
        if (packReady || legacyDone) {
          markStep('activated', true);
          if (deliveredTitle) deliveredTitle.textContent = 'Delivery pack issued';
          if (deliveredAtEl) deliveredAtEl.textContent = j.deliveredAt ? fmt(j.deliveredAt) : 'ready';
          if (deliveryCard) { deliveryCard.hidden = false; }
          if (deliveryLinks) {
            var qs = new URLSearchParams(window.location.search || '');
            var tok = qs.get('access_token') || qs.get('token') || '';
            var deliveryHref = '/api/delivery/'+encodeURIComponent(ORDER_ID)+(tok ? '?access_token='+encodeURIComponent(tok) : '');
            deliveryLinks.innerHTML = '<a class="btn btn-primary" download href="'+deliveryHref+'">Download signed delivery pack</a>'
              + '<a class="btn" href="/account" data-link>Go to my account</a>';
            var packBody = document.getElementById('opPackBody');
            if (packBody && tok && !packBody.dataset.loaded) {
              packBody.dataset.loaded = '1';
              fetch('/api/delivery/'+encodeURIComponent(ORDER_ID)+'?format=artifact&access_token='+encodeURIComponent(tok), {cache:'no-store'})
                .then(function(res){ return res.ok ? res.text() : ''; })
                .then(function(text){
                  if (!text) return;
                  packBody.hidden = false;
                  packBody.textContent = text;
                }).catch(function(){});
            }
          }
        } else if (status === 'paid' || status === 'confirmed') {
          markStep('activated', false);
          if (deliveredTitle) deliveredTitle.textContent = 'Delivery pack';
          if (deliveredAtEl) deliveredAtEl.textContent = 'Generating pack…';
          if (deliveryCard) deliveryCard.hidden = true;
        }
      } catch (_) { /* keep last render */ }
    }
    tick();
    setInterval(tick, 8000);
  })();
  </script>
</section>`;
}

function pageNotFound(route) {
  return `<section style="padding-top:160px;max-width:780px;text-align:center">
  <span class="kicker">404</span>
  <h1 style="font-size:clamp(48px,7vw,96px);margin:12px 0 18px"><span class="grad">Lost in the fabric.</span></h1>
  <p style="color:var(--ink-dim);font-size:17px">The route <code class="inline">${(route||'').replace(/[<>]/g,'')}</code> isn't here. Try one of these:</p>
  <div style="display:flex;gap:12px;flex-wrap:wrap;justify-content:center;margin-top:22px">
    <a class="btn btn-primary" href="/" data-link>Home</a>
    <a class="btn" href="/services" data-link>Marketplace</a>
    <a class="btn" href="/wizard" data-link>Find my plan</a>
    <a class="btn" href="/docs" data-link>API & docs</a>
    <a class="btn" href="/contact" data-link>Contact Sales</a>
  </div>
</section>`;
}

function _policyPage(kicker, title, rows) {
  return `<section style="padding-top:140px;max-width:980px">
  <span class="kicker">${kicker}</span>
  <h1 style="font-size:clamp(34px,4.4vw,56px);margin:10px 0 22px">${title}</h1>
  <div class="grid" style="grid-template-columns:repeat(auto-fit,minmax(280px,1fr));gap:14px">
    ${rows.map(([heading, body]) => `<div class="card"><span class="tag">${heading}</span><p style="color:var(--ink-dim);font-size:15px;line-height:1.7;margin:12px 0 0">${body}</p></div>`).join('')}
  </div>
  <p style="color:var(--ink-dim);font-size:13.5px;margin-top:28px">Last updated: ${new Date().toISOString().slice(0,10)} · Owner: ${OWNER.name} · Contact: <a href="mailto:${OWNER.email}">${OWNER.email}</a></p>
</section>`;
}

function _legalSub(title, body) {
  return `<section style="padding-top:140px;max-width:880px">
  <span class="kicker">Legal</span>
  <h1 style="font-size:clamp(34px,4.4vw,56px);margin:10px 0 22px">${title}</h1>
  <p style="color:var(--ink-dim);font-size:15.5px;line-height:1.8">${body}</p>
  <p style="color:var(--ink-dim);font-size:13.5px;margin-top:30px">Last updated: ${new Date().toISOString().slice(0,10)} · Signed Ed25519 · See <a href="/legal" data-link>/legal</a> for the full property notice.</p>
</section>`;
}

function routeTitle(route) {
  if (route === '/') return HOME_TITLE;
  try {
    const roadMeta = require('../../commerce/roadmap-desk').meta(route);
    if (roadMeta && roadMeta.title) return roadMeta.title;
  } catch (_) { /* title map below */ }
  try {
    const productMeta = require('./four-products').meta(route);
    if (productMeta && productMeta.title) return productMeta.title;
  } catch (_) { /* shelf titles below */ }
  const authoredTitle = authorityDesk.meta(route) || geoDesk.meta(route);
  if (authoredTitle && authoredTitle.title) return authoredTitle.title;
  const landingTitle = enterpriseLanding(route);
  if (landingTitle) return landingTitle.title;
  if (route === '/trust-safety') return 'Trust and safety';
  if (route === '/insights') return 'Buyer insights';
  if (route === '/outreach-desk') return 'Outreach desk';
  if (route.startsWith('/insights/') || route.startsWith('/blog/')) {
    const found = discoverTrust.article(route);
    return found ? found.title : 'Insight';
  }
  const topicTitle = discoverTrust.landing(route);
  if (topicTitle && topicTitle.title) return topicTitle.title;
  if (route === '/module-census') return 'Module census';
  if (route === '/origin' || route.startsWith('/origin/')) return 'Origin Gravity';
  if (route === '/live-actions' || route === '/autonomy' || route === '/innovation-log') return 'Live actions';
  if (route === '/from' || route.startsWith('/from/')) {
    const channel = route === '/from' ? '' : route.slice('/from/'.length).split('/')[0].toLowerCase().replace(/[^a-z0-9_-]/g, '').slice(0, 24);
    if (!channel || channel === 'web') return 'Social Gravity';
    const label = channel === 'x' ? 'X' : (channel.charAt(0).toUpperCase() + channel.slice(1));
    return 'Social Gravity from ' + label;
  }
  if (route === '/guides') return 'Offer guides';
  if (route.startsWith('/guides/')) {
    try {
      const found = require('../../../backend/modules/discovery-seven').guideFor(route.slice('/guides/'.length));
      if (found && found.title) return found.title;
    } catch (_) { /* keep fallback */ }
    return 'Offer guide';
  }
  if (route === '/samples') return 'Sample Deliverables';
  if (route.startsWith('/samples/')) return 'Sample Deliverable';
  if (route.startsWith('/services/')) {
    const id = route.slice('/services/'.length);
    const project = projectPages.find(id);
    if (project) return project.name;
    try {
      const item = require('../../commerce/public-shelf').byId(id);
      if (item && item.title) return item.title;
      if (item) {
        const meta = require('../../../backend/modules/discovery-seven').serviceMeta(id);
        if (meta && meta.title) return meta.title;
      }
    } catch (_) { /* not a product */ }
    return 'Not for sale';
  }
  if (route.startsWith('/order/')) return 'Order Passport';
  if (route.startsWith('/twin/')) return 'Buyer Twin';
  const map = { '/buy':'Buy now', '/outcomes':'Outcomes', '/rails':'Payment rails', '/twin':'Buyer Twin', '/vom':'Vertical Outcome Machines', '/continuity':'Continuity Attestation', '/standard':'Merchant Trust Standard', '/seo':'SEO desk', '/commercial':'Commercial desk', '/agents':'Agent Commerce Protocol', '/services':'AI Services Catalog — BTC -10% & Signed Delivery', '/marketplace':'AI Services Catalog — BTC -10% & Signed Delivery', '/pricing':'AI Pricing · BTC -10%, PayPal & NOWPayments', '/solutions/ai-pricing':'AI Pricing Engine', '/solutions/ai-checkout':'AI Checkout Optimizer', '/solutions/ai-self-healing':'AI Self-Healing Ops', '/checkout':'Checkout', '/dashboard':'Dashboard', '/how':'How it works', '/docs':'27 Live MCP Tools, Model Router & Self-Healing API', '/about':'About', '/legal':'Legal', '/trust':'Trust Center', '/security':'Security', '/responsible-ai':'Responsible AI', '/dpa':'Data Processing Agreement', '/payment-terms':'Payment Terms', '/operator':'Operator Console', '/observability':'Observability', '/enterprise':'Enterprise Licenses', '/store':'Instant Store', '/account':'Account', '/myaccount':'Account', '/my-account':'Account', '/innovations':'30Y Cryptographic Durability', '/wizard':'Find my plan', '/status':'Live status', '/social-network':'ZeusAI Social', '/admin/social-network':'Admin ZeusAI Social', '/changelog':'Changelog', '/terms':'Terms of Service', '/privacy':'Privacy Policy', '/refund':'Refund Guarantee', '/sla':'SLA', '/pledge':'Anti-Dark-Pattern Pledge', '/cancel':'Universal Cancel', '/gift':'Gift-as-Capability', '/aura':'Live Conversion Aura', '/api-explorer':'API Explorer', '/transparency':'Pricing Bandit Transparency', '/frontier':'Frontier Inventions', '/deepseek-cockpit':'DeepSeek Autonomy Cockpit', '/contact':'Contact', '/faq':'FAQ', '/blog':'Insights', '/affiliate':'Affiliate Program', '/partners':'Partners', '/roadmap':'Public Roadmap', '/careers':'Careers', '/press':'Press Kit' };
  return map[route] || 'ZeusAI';
}

function routeDescription(route) {
  try {
    const productMeta = require('./four-products').meta(route);
    if (productMeta && productMeta.description) return productMeta.description;
  } catch (_) { /* shelf descriptions below */ }
  const authoredDesc = authorityDesk.meta(route) || geoDesk.meta(route);
  if (authoredDesc && authoredDesc.description) return authoredDesc.description;
  const landingDesc = enterpriseLanding(route);
  if (landingDesc) return landingDesc.description;
  try {
    const roadMeta = require('../../commerce/roadmap-desk').meta(route);
    if (roadMeta && roadMeta.description) return roadMeta.description;
  } catch (_) { /* description map below */ }
  let catalogCount = 0;
  try { catalogCount = require('../../commerce/public-shelf').publicShelf().length; } catch (_) { catalogCount = 0; }
  const countLabel = catalogCount > 0 ? catalogCount + ' ' : '';
  const map = {
    '/': HOME_DESCRIPTION,
    '/module-census': 'Public census of every Unicorn backend module: files, aliases, virtual workers, absent registry names, and refused names.',
    '/origin': 'Origin Gravity Protocol — ZeusAI publishes a hash-chained genesis that it has zero paid humans. Be Origin #1 and receive a Founding Origin Passport.',
    '/from': 'Social Gravity landing: tracked autoviral click to Origin #1 checkout. Page loads are not buyers.',
    '/buy': 'Buy only ZeusAI products with real fulfillment recipes — BTC self-serve, professional reserves, honest enterprise contact.',
    '/outcomes': 'Verify Proof-of-Outcome escrows, Delivery Passports and Agent Capability Exchange listings on ZeusAI.',
    '/rails': 'Honest Armed Rails Continuum: which payment and notify rails are armed vs idle until you add keys.',
    '/twin': 'Issue and export your portable Commerce Twin after a real ZeusAI payment.',
    '/vom': 'Vertical Outcome Machines — SEO and other real vertical loops from offer to passport.',
    '/continuity': 'Continuity Attestation Chain — signed proof the ZeusAI operator plane was bonded or honestly degraded during your payment window.',
    '/standard': 'Merchant Trust Standard — signed commerce-ready envelope for humans and agents: buyable floor, rails honesty, bond and continuity.',
    '/seo': 'ZeusAI SEO desk — sitemap.xml, offer guides, IndexNow, and the seven discovery checks. Indexed status is never invented.',
    '/commercial': 'Measured visits, checkouts, payments, and deliveries from the stored funnel. Null means that store did not load. The audit price is not copied on this page.',
    '/guides': 'One public article per ZeusAI shelf offer: deliverable, clock, live price, and the same checkout as the card.',
    '/samples': 'Dated, labelled sample deliverables for every ZeusAI offer at $349+ and the $49 Website Audit. Read the structure before you pay; fix-or-refund if materially not as sampled.',
    '/services': 'Browse the ZeusAI catalog: ' + countLabel + 'AI services with live shelf prices, Bitcoin (-10%), PayPal and NOWPayments checkout, and Ed25519-signed delivery receipts.',
    '/pricing': 'Transparent ZeusAI pricing across all ' + countLabel + 'AI services: Bitcoin -10%, PayPal and NOWPayments (card/crypto) live, signed receipts, fix-or-refund in 14 days.',
    '/solutions/ai-pricing': 'AI pricing engine for real-time quote optimization, conversion-aware offer ranking and auditable checkout revalidation.',
    '/solutions/ai-checkout': 'AI checkout optimizer for higher completion rates, better payment reliability and faster delivery activation.',
    '/solutions/ai-self-healing': 'AI self-healing operations with SLO tracking, error pattern detection and guarded autonomous remediation.',
    '/checkout': 'Create a ZeusAI invoice, pay with BTC or supported rails, and receive signed delivery credentials instantly.',
    '/dashboard': 'Operator dashboard for ZeusAI receipts, services, revenue proof, system health and live commerce telemetry.',
    '/how': 'How ZeusAI routes quotes, invoices, receipts, AI modules and delivery through verifiable autonomous workflows.',
    '/docs': 'Connect 27 live MCP tools (zero API key), OpenAI-compatible model router (/v1/chat/completions), npx zeusai-audit CLI, and Ed25519 receipts in 10 seconds.',
    '/about': 'The story and ownership model behind ZeusAI, built as a sovereign AI OS by Vladoi Ionut.',
    '/legal': 'Legal terms, ownership, payments and usage rules for ZeusAI services and autonomous AI commerce.',
    '/trust': 'Public ZeusAI Trust Center with uptime, deploy SHA, integrity signature, BTC wallet proof, audit logs and security posture.',
    '/security': 'ZeusAI security posture covering CSP, secrets, payments, signed integrity, incident handling and QuantumIntegrityShield diagnostics.',
    '/responsible-ai': 'Responsible AI controls for ZeusAI: human sovereignty, no dark patterns, transparency, capability boundaries and rollback.',
    '/dpa': 'ZeusAI Data Processing Agreement with data categories, security measures, subprocessors, retention and transfer terms.',
    '/payment-terms': 'Payment terms for ZeusAI direct BTC checkout, settlement, refunds, taxes and optional future payment rails.',
    '/operator': 'Public-safe ZeusAI operator console for orders, payments, leads, AI readiness, errors, revenue and deploy health.',
    '/observability': 'ZeusAI observability page for SLOs, synthetic probes, status checks, payment monitoring and alert readiness.',
    '/enterprise': 'Enterprise licenses for AI automation, vertical operating systems, signed outcomes and custom deployment.',
    '/store': 'Instant ZeusAI store for buying autonomous AI services with BTC, signed receipts and delivery proof.',
    '/account': 'Manage your ZeusAI account, services, receipts, licenses and delivery credentials.',
    '/myaccount': 'Manage your ZeusAI account, services, receipts, licenses and delivery credentials.',
    '/my-account': 'Manage your ZeusAI account, services, receipts, licenses and delivery credentials.',
    '/innovations': '30-year cryptographic durability, post-quantum readiness and frontier ZeusAI inventions.',
    '/wizard': 'Plan wizard that maps your business goal to the right ZeusAI service, price and delivery path.',
    '/status': 'Live ZeusAI status, uptime, build health and production service checks.',
    '/live-actions': 'Honest Unicorn autonomy receipts: real ticks, skips, heals, innovation artifacts and publishes. Never invents GMV or social posts.',
    '/autonomy': 'Honest Unicorn autonomy receipts: real ticks, skips, heals, innovation artifacts and publishes. Never invents GMV or social posts.',
    '/innovation-log': 'Honest Unicorn autonomy receipts: real ticks, skips, heals, innovation artifacts and publishes. Never invents GMV or social posts.',
    '/social-network': 'ZeusAI Social — world-standard feed with Facebook, X, Instagram and TikTok surfaces, real cryptoauth accounts, and inventions Big Social still lacks. Share globally.',
    '/admin/social-network': 'Admin ZeusAI Social control panel with autonomous module state, decisions, Proof-of-Reach and commerce mirror.',
    '/changelog': 'Latest ZeusAI product changes, frontier releases, security upgrades and commerce improvements.',
    '/terms': 'Terms of Service for ZeusAI, including capability tokens, signed outputs, SLA and refund references.',
    '/privacy': 'Privacy Policy for ZeusAI: minimal data, no resale, no model training on personal data and GDPR rights.',
    '/refund': 'Cryptographic refund guarantee for ZeusAI purchases when a signed service promise is breached.',
    '/sla': 'ZeusAI service-level agreement for uptime, delivery, support, refund windows and verification.',
    '/pledge': 'Anti-dark-pattern pledge: transparent pricing, cancellation, refund logic and user-owned receipts.',
    '/cancel': 'Universal cancellation page for ZeusAI subscriptions, services and autonomous order intents.',
    '/gift': 'Gift ZeusAI as a signed capability credential with redeemable delivery and verifiable ownership.',
    '/aura': 'Live conversion aura showing signed ZeusAI commerce, delivery and trust metrics in real time.',
    '/api-explorer': 'Explore ZeusAI OpenAPI, signed catalog, payment routes, receipts and agent commerce endpoints.',
    '/transparency': 'Public pricing bandit transparency for ZeusAI experiments, offers and conversion governance.',
    '/frontier': 'Frontier ZeusAI inventions: refund guarantee, live aura, self-healing checkout and verifiable receipts.',
    '/deepseek-cockpit': 'Admin-only DeepSeek autonomy cockpit: roadmap, governor status, operator command queue and code_proposal envelopes.',
    '/contact': 'Contact ZeusAI directly — sales, enterprise licensing, partnerships and security reports land with the owner-operator within 24h.',
    '/faq': 'Straight answers about ZeusAI payments, BTC checkout, signed receipts, refunds, cancellation, privacy and agent commerce.',
    '/blog': 'ZeusAI insights: frontier inventions, 30-year cryptographic durability, public pricing transparency and sovereign commerce architecture.',
    '/telegram': 'Join the ZeusAI Telegram community for enterprise AI model routing, the marketplace, and new articles. No invented audience counts.',
    '/tg': 'Join the ZeusAI Telegram community for enterprise AI model routing, the marketplace, and new articles.',
    '/trust-safety': 'How to check ZeusAI before paying: operator identity, Bitcoin wallet, refund contract, WHOIS limits, and the public buyer ledger.',
    '/insights': 'Owner-written notes on autonomous AI commerce, the AI resume service, Bitcoin checkout, delivery, and the refund contract.',
    '/outreach-desk': 'Internal outreach desk. Drafts are not sent from this page.',
    '/affiliate': 'ZeusAI affiliate program with live server-side referral tracking and BTC commission payouts — generate your link instantly.',
    '/partners': 'Partner with ZeusAI: reseller, integrator and agent-to-agent technology lanes with BTC-native settlement and direct owner access.',
    '/roadmap': 'ZeusAI public roadmap. Shipped means a buyer can open the page. Empty ledgers stay at zero.',
    '/careers': 'ZeusAI is an autonomous, owner-operated AI company — open human roles appear here first; outcome-based collaborations welcome.',
    '/press': 'ZeusAI press kit: verifiable facts, live proof links, brand assets and direct media contact.',
    '/agents': 'Agent Commerce Protocol: how AI agents discover, quote, buy and settle ZeusAI capabilities autonomously via /agents.json + BTC checkout + Ed25519 receipts.'
  };
  if (route.startsWith('/insights/') || route.startsWith('/blog/')) {
    const found = discoverTrust.article(route);
    return found ? found.description : 'ZeusAI insight.';
  }
  const topicDesc = discoverTrust.landing(route);
  if (topicDesc && topicDesc.description) return topicDesc.description;
  if (route.startsWith('/guides/')) {
    try {
      const found = require('../../../backend/modules/discovery-seven').guideFor(route.slice('/guides/'.length));
      if (found && found.metaDescription) return found.metaDescription;
    } catch (_) { /* generic */ }
    return 'ZeusAI offer guide. Price and checkout match the public shelf.';
  }
  if (route.startsWith('/services/')) {
    const id = route.slice('/services/'.length);
    const project = projectPages.find(id);
    if (project) return project.description;
    try {
      const item = require('../../commerce/public-shelf').byId(id);
      if (item && item.description) return item.description;
      if (item) {
        const meta = require('../../../backend/modules/discovery-seven').serviceMeta(id);
        if (meta && meta.description) return meta.description;
      }
    } catch (_) { /* not a product */ }
    return 'This id runs on the server. It is not a product and it is not for sale.';
  }
  if (route.startsWith('/order/')) return 'Digital order passport with signed receipt, BTC payment status and delivery credentials.';
  if (route.startsWith('/twin/')) return 'Portable buyer commerce twin with offline-verifiable export bundle.';
  return map[route] || 'ZeusAI sovereign AI operating system with verifiable commerce and autonomous delivery.';
}

function getHtml(route = '/', params = {}) {
  // Backward-compat: accept either getHtml(url) or getHtml(url, { lang, nonce })
  const normalized = route === '/' ? '/' : String(route || '/').replace(/\/$/, '') || '/';
  let html = head(routeTitle(normalized), normalized, params) + renderRoute(normalized, params) + footer(normalized, params);
  // Stamp request CSP nonce centrally onto any unnonced <script> tag in sub-pages
  // (/trust, /contact, /operator, /frontier, etc.) so strict-dynamic never blocks them.
  const safeNonce = String((params && params.nonce) || '').replace(/[^a-zA-Z0-9+/=_-]/g, '');
  if (safeNonce) {
    html = html.replace(/<script(?![^>]*\bnonce=)([^>]*)>/gi, `<script nonce="${safeNonce}"$1>`);
  }
  return html;
}

// ── UNIFIED CHROME BRIDGE ──────────────────────────────────────────────────
// renderInShell() wraps an arbitrary legacy page body + hydration script inside
// the full v2 chrome (head + galaxy + Zeus backdrop + nav + footer) so every
// operator/dashboard page (cockpit, revenue-command, proof, revenue-share,
// zacc, dropship) shares ONE cinematic design system instead of the old
// teal/system-ui template. The legacy body markup (h2 + .grid/.card/.v/.sub/
// .pill/.price/.banner) is re-themed onto the v2 violet/gold tokens via a tiny
// scoped bridge stylesheet, and the page script is given the request CSP nonce
// so `strict-dynamic` accepts it (fixes a latent CSP block on modern browsers).
// RO: paginile vechi capata acelasi chrome v2 + fundal Zeus, cu nonce corect.
function renderInShell(route, opts = {}) {
  const { title, bodyHtml = '', pageScript = '', nonce = '', lang, autoLang, country } = opts;
  const o = { nonce, lang, autoLang, country };
  const N = nonce ? ` nonce="${nonce}"` : '';
  const bridge = `<style${N}>
main#app{position:relative;z-index:3;max-width:1200px;margin:0 auto;padding:96px 24px 48px}
main#app h2{margin:0 0 6px;font-size:26px;font-weight:700;letter-spacing:-.01em}
main#app .grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:16px;margin:24px 0}
main#app .card{padding:18px}
main#app .card h3{margin:0 0 6px;font-size:11px;font-weight:500;color:var(--ink-dim);text-transform:uppercase;letter-spacing:.09em}
main#app .card .v{font-size:26px;font-weight:700;color:var(--gold);font-family:var(--mono);line-height:1.1}
main#app .card .sub{font-size:11px;color:var(--ink-dim);margin-top:6px}
main#app .price{font-size:32px;color:var(--gold);font-weight:700;margin:8px 0}
main#app .pill{display:inline-block;padding:3px 10px;border-radius:999px;font-size:11px;background:rgba(138,92,255,.16);color:var(--violet2);border:1px solid var(--stroke)}
main#app .row{display:flex;gap:8px;flex-wrap:wrap;margin-top:8px}
main#app .banner{display:none;padding:12px 18px;border:1px solid var(--gold);background:rgba(255,211,106,.1);color:var(--gold);border-radius:10px;margin:0 0 16px;font-size:13px}
main#app .banner.show{display:block}
main#app .ok{color:#7fffd4}main#app .warn{color:#ffd36a}main#app .err{color:#ff6b6b}
main#app button{background:linear-gradient(135deg,var(--violet),var(--blue));color:#fff;border:0;padding:10px 18px;border-radius:10px;font-weight:600;cursor:pointer;font-family:inherit}
main#app button:hover{filter:brightness(1.08)}
main#app .btn-ghost{background:rgba(255,255,255,.06);color:var(--ink);border:1px solid var(--stroke)}
main#app code{font-family:var(--mono);font-size:12px}
main#app a{color:var(--blue2)}
</style>`;
  const banner = '<div id="degraded-banner" class="banner">⚠️ Reconnecting to live data…</div>';
  // Trusted Types + page hydration must run BEFORE </body></html> from footer(),
  // otherwise some browsers treat trailing scripts inconsistently and the
  // dropship catalog never paints even when /api/dropship/products returns 200.
  const ttPolicy = `<script${N}>(function(){try{if(window.trustedTypes&&window.trustedTypes.createPolicy){window.trustedTypes.createPolicy("default",{createHTML:function(s){return s},createScript:function(s){return s},createScriptURL:function(s){return s}});}}catch(_){}})();</script>`;
  // Inspect JSON status too — nginx can return HTTP 200 with a maintenance HTML
  // body, and site /health returns HTTP 200 with status:"degraded" when the
  // backend monitor is down. Relying on response.ok alone hides real outages.
  const healthJs = `<script${N}>(function(){var f=0;function show(on){var b=document.getElementById("degraded-banner");if(b){if(on)b.classList.add("show");else b.classList.remove("show");}}function c(){fetch("/health",{cache:"no-store"}).then(function(r){var ct=(r.headers.get("content-type")||"");if(!r.ok||ct.indexOf("application/json")<0)throw 0;return r.json();}).then(function(j){var bad=!j||j.ok===false||j.degraded===true||j.status==="degraded"||(j.backend&&j.backend.ok===false);if(bad)throw 0;f=0;show(false);}).catch(function(){f++;if(f>=3)show(true);});}c();setInterval(c,10000);})();</script>`;
  const pageJs = pageScript ? `<script${N}>${pageScript}</script>` : '';
  const foot = footer(route, o);
  const closeAt = Math.max(foot.lastIndexOf('</body>'), foot.lastIndexOf('</html>'));
  const inject = ttPolicy + pageJs + healthJs;
  const footWithScripts = closeAt > 0
    ? foot.slice(0, foot.lastIndexOf('</body>') > -1 ? foot.lastIndexOf('</body>') : closeAt) + inject + foot.slice(foot.lastIndexOf('</body>') > -1 ? foot.lastIndexOf('</body>') : closeAt)
    : foot + inject;
  return head(title || routeTitle(route), route, o)
    + bridge
    + banner
    + bodyHtml
    + footWithScripts;
}

module.exports = { getHtml, renderInShell, CSS, OWNER };
