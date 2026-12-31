// =============================================================================
// OWNERSHIP: Vladoi Ionut · vladoi_ionut@yahoo.com
// BTC: bc1q4f7e66z87mdfj56kz0dj5hvcnpmh0qh4wuv22e
// =============================================================================
/**
 * sovereign-commerce.js — REAL end-to-end sales layer for ZeusAI/Unicorn.
 * ----------------------------------------------------------------------------
 * Purpose: sell real Unicorn services from the site, settle directly on-chain
 * into the owner's existing BTC wallet, and deliver the service automatically
 * on payment confirmation. No custodian. No middleman. Self-sovereign.
 *
 * How payment matching works WITHOUT a wallet server and WITHOUT per-order
 * addresses: each order pays a unique amount (base satoshis + small nonce
 * 1..999). A background watcher polls mempool.space for incoming txs to the
 * owner's static address and matches incoming outputs by exact sat amount.
 * This is a well-known pattern used since 2013 by BTCPay/OpenNode-style
 * minimal checkouts.
 *
 * Delivery: on payment confirmation, the order is marked 'paid', an access
 * entitlement is appended to data/entitlements.jsonl, and a one-time access
 * token is issued (surfaced via /api/order/:id/status and shown on the
 * checkout page). The buyer receives a W3C Verifiable Credential receipt.
 *
 * Routes exposed (additive, handled BEFORE legacy dispatcher):
 *   POST /api/checkout/create        — create order (body: serviceId, qty, email?, currency?)
 *   GET  /checkout/:orderId          — human checkout page (QR + status polling)
 *   GET  /api/order/:orderId/status  — JSON status (pending/paid/expired)
 *   GET  /api/entitlements/:token    — verify entitlement and return grant info
 *   GET  /api/commerce/price         — BTC price (cached 5 min, multi-oracle)
 *   GET  /api/commerce/health        — watcher status + last scan
 *   POST /api/commerce/reconcile     — admin-triggered scan (HMAC: X-Commerce-Auth)
 *
 * ENV:
 *   BTC_WALLET_ADDRESS (default bc1q4f7e66z...) — destination for all payments
 *   COMMERCE_DATA_DIR  (default ./data/commerce)
 *   COMMERCE_WATCH_MS  (default 45000)          — poll interval
 *   COMMERCE_ORDER_TTL_MIN (default 60)         — minutes until order expires
 *   COMMERCE_MIN_CONFS (default 0)              — 0 = accept mempool (0-conf)
 *   COMMERCE_ADMIN_SECRET (optional)            — HMAC for admin endpoints
 *   COMMERCE_MEMPOOL_BASE (default https://mempool.space/api)
 *   COMMERCE_PRICE_FALLBACK_USD (default 60000)
 */
'use strict';

const fs       = require('fs');
const path     = require('path');
const http     = require('http');
const https    = require('https');
const crypto   = require('crypto');

// ── Real commerce metrics (kills fake Math.random on the SITE path) ─────────
// Counters live in src/monitoring/commerce-metrics.js. Best-effort require so
// the money path never depends on the metrics module being present.
let _metrics = null;
try { _metrics = require('../monitoring/commerce-metrics'); } catch (_) { _metrics = null; }
function _metricInc(name) { try { if (_metrics) _metrics.inc(name); } catch (_) { /* metrics are best-effort */ } }

// ── Defense-in-depth rate limiter for POST /api/checkout/create ─────────────
// Per-IP token bucket. Bypassed in tests and when COMMERCE_RATE_LIMIT=0 so the
// unit suite and internal reconciliation flows are never throttled.
const _RATE_LIMIT_DISABLED = process.env.NODE_ENV === 'test' || String(process.env.COMMERCE_RATE_LIMIT || '') === '0';
let _checkoutLimiter = null;
try {
  const { createLimiter } = require('../lib/rate-limiter');
  _checkoutLimiter = createLimiter({
    max: Math.max(1, +(process.env.COMMERCE_CHECKOUT_RATE_MAX || 20)),
    windowMs: 60 * 1000,
  });
} catch (_) { _checkoutLimiter = null; }
function _clientIp(req) {
  const xf = String((req && req.headers && req.headers['x-forwarded-for']) || '').split(',')[0].trim();
  if (xf) return xf;
  return (req && req.socket && req.socket.remoteAddress)
    || (req && req.connection && req.connection.remoteAddress)
    || 'unknown';
}

// ── Delivery hook (set by src/index.js after module load) ───────────────────
// Avoids a circular require: index.js registers runDeliveryForReceipt here
// after both modules are loaded. sovereign-commerce calls it fire-and-forget
// when an order transitions to 'paid'. Signature: hook(receiptLike) -> any.
let _deliveryHook = null;
function setDeliveryHook(fn) {
  _deliveryHook = typeof fn === 'function' ? fn : null;
}
function _fireDelivery(order) {
  if (!order) return;
  try {
    const ogp = require('../../backend/modules/origin-gravity-os');
    ogp.recordPaidHuman({
      orderId: order.orderId,
      id: order.orderId,
      status: 'paid',
      serviceId: order.serviceId || order.plan,
      rail: order.paid_via || order.paidVia || 'btc',
      paidAt: order.paid_at,
    });
  } catch (e) {
    console.warn('[commerce] origin gravity paid:', e && e.message);
  }
  // World-Standard settle bridge (PoOP escrow + CTP twin) — before pack delivery
  try {
    const wsiBridge = require('../commerce/wsi-settle-bridge');
    wsiBridge.onPaymentConfirmed(order);
  } catch (e) {
    console.warn('[commerce] wsi paid bridge:', e && e.message);
  }
  // Post-Pay Closure — CLOS ack when digital delivery fires
  try {
    const ppcos = require('../commerce/post-pay-closure-os');
    if (ppcos && typeof ppcos.onDeliveryFired === 'function') ppcos.onDeliveryFired(order);
  } catch (_) { /* optional */ }
  // The encrypted private report is delivered by the recovery-code endpoint.
  // Never send a generic fulfillment pack for this dedicated SKU.
  if (!_deliveryHook || String(order.serviceId).startsWith('project-report:')) return;
  try {
    let railPatch = { method: 'BTC', paid_via: 'btc', providerRef: null };
    try {
      const pcos = require('../commerce/perfection-continuum-os');
      railPatch = Object.assign(railPatch, pcos.deliveryReceiptPatch(order));
    } catch (_) { /* PCOS optional */ }
    const receiptLike = {
      id: order.orderId,
      orderId: order.orderId,
      serviceId: order.serviceId,
      serviceName: order.serviceName,
      email: (order.buyer && order.buyer.email) || '',
      customerEmail: (order.buyer && order.buyer.email) || '',
      status: 'paid',
      method: railPatch.method || 'BTC',
      paid_via: railPatch.paid_via || 'btc',
      paidVia: railPatch.paidVia || railPatch.paid_via || 'btc',
      providerRef: railPatch.providerRef || null,
      txid: railPatch.txid != null ? railPatch.txid : ((order.txids && order.txids[0]) || null),
      amount_sats: order.amount_sats,
      amount_btc: order.amount_btc,
      currency: order.currency,
      subtotal_fiat: order.subtotal_fiat,
      paid_at: order.paid_at,
      access_token: order.access_token,
      entitlement_id: order.entitlement_id,
      // Pass-through so fulfillment packs can personalize from checkout inputs
      buyer: order.buyer || { email: (order.buyer && order.buyer.email) || '', inputs: {} },
      meta: Object.assign({}, order.meta || {}, {
        inputs: (order.meta && order.meta.inputs) || (order.buyer && order.buyer.inputs) || {},
        brief: (order.meta && order.meta.brief) || undefined,
        buyMode: order.buy_mode || (order.meta && order.meta.buyMode),
        requiresHumanFulfillment: !!(order.meta && order.meta.requiresHumanFulfillment),
      }),
      buy_mode: order.buy_mode || (order.meta && order.meta.buyMode),
      plan: order.serviceId,
      amount: order.subtotal_fiat,
    };
    if (Array.isArray(order.bundleIds) && order.bundleIds.length > 1) {
      receiptLike.services = order.bundleIds.slice();
      receiptLike.bundleIds = order.bundleIds.slice();
    }
    let payFulfill = null;
    try { payFulfill = require('../commerce/pay-fulfill'); } catch (_) { payFulfill = null; }
    // Delivery must run synchronously so settle never races the buyer poll /
    // payment-honesty contract. Emails stay async via settleAndNotify.
    if (payFulfill && typeof payFulfill.runDeliveryOnce === 'function') {
      payFulfill.runDeliveryOnce(receiptLike, _deliveryHook);
    } else {
      Promise.resolve(_deliveryHook(receiptLike)).catch((e) =>
        console.warn('[commerce] delivery hook error for ' + order.orderId + ':', e && e.message)
      );
    }
    if (payFulfill && typeof payFulfill.settleAndNotify === 'function') {
      Promise.resolve(payFulfill.settleAndNotify({
        receipt: receiptLike,
        source: order.paid_via || railPatch.paid_via || 'btc',
      })).catch((e) =>
        console.warn('[commerce] pay-fulfill notify error for ' + order.orderId + ':', e && e.message)
      );
    }
  } catch (e) {
    console.warn('[commerce] delivery hook fire error for ' + order.orderId + ':', e.message);
  }
}

// ── Config ──────────────────────────────────────────────────────────────────
const OWNER_BTC = (process.env.BTC_WALLET_ADDRESS || process.env.OWNER_BTC_ADDRESS || 'bc1q4f7e66z87mdfj56kz0dj5hvcnpmh0qh4wuv22e').trim();
const OWNER_NAME   = process.env.OWNER_NAME  || 'Vladoi Ionut';
const OWNER_DOMAIN = process.env.PUBLIC_APP_URL || 'https://zeusai.pro';
const DATA_DIR     = process.env.COMMERCE_DATA_DIR || path.join(process.cwd(), 'data', 'commerce');
const ORDERS_FILE  = path.join(DATA_DIR, 'orders.jsonl');
const ENTITL_FILE  = path.join(DATA_DIR, 'entitlements.jsonl');
const STATE_FILE   = path.join(DATA_DIR, 'state.json');
const EXCEPTIONS_FILE = path.join(DATA_DIR, 'payment-exceptions.jsonl');
const WATCH_MS     = Math.max(15000, +(process.env.COMMERCE_WATCH_MS || 45000));
const ORDER_TTL_MS = Math.max(5, +(process.env.COMMERCE_ORDER_TTL_MIN || 60)) * 60 * 1000;
const MIN_CONFS    = Math.max(0, +(process.env.COMMERCE_MIN_CONFS || 0));
const ACCEPT_LATE_PAY = String(process.env.SOVEREIGN_ACCEPT_LATE_PAY || '') === '1';
// Tiered confirmation policy by USD amount (RO+EN):
//   < $50         → 0-conf (mempool acceptable)
//   $50–$1,000    → require 1 confirmation
//   > $1,000      → require 3 confirmations
// Override the entire policy via COMMERCE_TIERED_CONFS=disabled, or tune
// thresholds via COMMERCE_CONFS_TIER1_USD / TIER2_USD / TIER1_CONFS / TIER2_CONFS.
const TIERED_CONFS_ENABLED = String(process.env.COMMERCE_TIERED_CONFS || 'enabled').toLowerCase() !== 'disabled';
const TIER1_USD   = Math.max(0, +(process.env.COMMERCE_CONFS_TIER1_USD || 50));
const TIER2_USD   = Math.max(TIER1_USD, +(process.env.COMMERCE_CONFS_TIER2_USD || 1000));
const TIER1_CONFS = Math.max(0, +(process.env.COMMERCE_CONFS_TIER1_CONFS || 1));
const TIER2_CONFS = Math.max(TIER1_CONFS, +(process.env.COMMERCE_CONFS_TIER2_CONFS || 3));
function requiredConfsForUsd(usd) {
  if (!TIERED_CONFS_ENABLED) return MIN_CONFS;
  const n = Number(usd || 0);
  if (n >= TIER2_USD) return Math.max(MIN_CONFS, TIER2_CONFS);
  if (n >= TIER1_USD) return Math.max(MIN_CONFS, TIER1_CONFS);
  return MIN_CONFS;
}
const ADMIN_SECRET = process.env.COMMERCE_ADMIN_SECRET || '';
const MEMPOOL_BASE = (process.env.COMMERCE_MEMPOOL_BASE || 'https://mempool.space/api').replace(/\/+$/, '');
const MEMPOOL_FALLBACKS = String(process.env.COMMERCE_MEMPOOL_FALLBACKS || 'https://blockstream.info/api,https://mempool.emzy.de/api')
  .split(',')
  .map((s) => String(s || '').trim().replace(/\/+$/, ''))
  .filter(Boolean)
  .filter((u) => u !== MEMPOOL_BASE);
const EXPLORER_BASES = [MEMPOOL_BASE].concat(MEMPOOL_FALLBACKS);
const PRICE_FALLBACK_USD = +(process.env.COMMERCE_PRICE_FALLBACK_USD || 60000);
const CATALOG_SEEN_FILE = path.join(process.env.COMMERCE_DATA_DIR || path.join(process.cwd(), 'data', 'commerce'), 'catalog-seen.json');

// ── Storage ─────────────────────────────────────────────────────────────────
fs.mkdirSync(DATA_DIR, { recursive: true });
const ORDERS = new Map();     // orderId -> order (in-memory; persisted on change)
const AMT_INDEX = new Map();  // amountSats -> orderId (pending only; fast match)
const SEEN_TXIDS = new Set(); // crediting txs already applied (from state file)
const CATALOG_SEEN = new Map(); // serviceId -> firstSeenAtMs (for /api/catalog/diff)
const PAYMENT_EXCEPTIONS = new Map(); // txid -> latest payment exception

// A report payment observed before the deadline can still be awaiting
// confirmations after a restart. This exception is pinned to the original tx.
function pendingReportTx(order) {
  return order.status === 'pending' && String(order.serviceId).startsWith('project-report:') &&
    order.tx_seen === true && order.paid_sats_observed === order.amount_sats &&
    Array.isArray(order.txids) && order.txids.some(isBitcoinTxid);
}

function _forEachJsonlLineSync(filePath, onLine) {
  let fd = null;
  try {
    fd = fs.openSync(filePath, 'r');
    const chunk = Buffer.allocUnsafe(64 * 1024);
    let carry = Buffer.alloc(0);
    for (;;) {
      const n = fs.readSync(fd, chunk, 0, chunk.length, null);
      if (n <= 0) break;
      const data = carry.length ? Buffer.concat([carry, chunk.subarray(0, n)]) : chunk.subarray(0, n);
      const lastNl = data.lastIndexOf(0x0a);
      if (lastNl < 0) {
        carry = Buffer.from(data);
        continue;
      }
      carry = Buffer.from(data.subarray(lastNl + 1));
      const text = data.subarray(0, lastNl).toString('utf8');
      for (const line of text.split('\n')) {
        if (line) onLine(line);
      }
    }
    if (carry.length) {
      const tail = carry.toString('utf8');
      if (tail) onLine(tail);
    }
  } finally {
    if (fd !== null) {
      try { fs.closeSync(fd); } catch (_) {}
    }
  }
}

function loadState() {
  try {
    if (fs.existsSync(STATE_FILE)) {
      const s = JSON.parse(fs.readFileSync(STATE_FILE, 'utf8'));
      for (const t of (s.seenTxids || [])) SEEN_TXIDS.add(t);
    }
  } catch {}
  // Replay orders from JSONL in 64 KB chunks (keeps boot sync without giant string split).
  try {
    if (fs.existsSync(ORDERS_FILE)) {
      const latest = new Map();
      _forEachJsonlLineSync(ORDERS_FILE, (l) => {
        try { const o = JSON.parse(l); if (o && o.orderId) latest.set(o.orderId, o); } catch {}
      });
      for (const o of latest.values()) {
        ORDERS.set(o.orderId, o);
        if ((o.status === 'pending' && Date.now() < o.expires_at_ms) || pendingReportTx(o)) {
          AMT_INDEX.set(o.amount_sats, o.orderId);
        }
      }
    }
  } catch (e) { console.warn('[commerce] replay error:', e.message); }
}
function loadPaymentExceptions() {
  try {
    if (!fs.existsSync(EXCEPTIONS_FILE)) return;
    _forEachJsonlLineSync(EXCEPTIONS_FILE, (line) => {
      try {
        const ex = JSON.parse(line);
        if (ex && ex.txid) PAYMENT_EXCEPTIONS.set(String(ex.txid), ex);
      } catch (_) {}
    });
  } catch (e) { console.warn('[commerce] exception replay error:', e.message); }
}
function persistOrder(order) {
  try {
    fs.appendFileSync(ORDERS_FILE, JSON.stringify(order) + '\n');
  } catch (e) { console.warn('[commerce] persist error:', e.message); }
}
function persistEntitlement(ent) {
  try {
    fs.appendFileSync(ENTITL_FILE, JSON.stringify(ent) + '\n');
  } catch (e) { console.warn('[commerce] entitl persist error:', e.message); }
}
function persistState() {
  try {
    const keep = Array.from(SEEN_TXIDS).slice(-5000);
    fs.writeFileSync(STATE_FILE, JSON.stringify({ seenTxids: keep, updatedAt: new Date().toISOString() }));
  } catch {}
}
function nearestPendingAmount(outSats) {
  const target = Number(outSats || 0);
  if (!(target > 0)) return { closestOrderId: null, delta: null };
  let best = null;
  for (const [amount, orderId] of AMT_INDEX) {
    const amt = Number(amount);
    if (!(amt > 0)) continue;
    const delta = target - amt;
    const pct = Math.abs(delta) / amt;
    if (pct <= 0.05 && (!best || Math.abs(delta) < Math.abs(best.delta))) {
      best = { closestOrderId: orderId, delta };
    }
  }
  return best || { closestOrderId: null, delta: null };
}
function latestPaymentExceptionForOrder(orderId) {
  const id = String(orderId || '');
  let latest = null;
  for (const ex of PAYMENT_EXCEPTIONS.values()) {
    if (!ex || String(ex.closestOrderId || '') !== id) continue;
    if (!latest || String(ex.createdAt || '') > String(latest.createdAt || '')) latest = ex;
  }
  return latest;
}
function findExpiredOrderByExactAmountSats(outSats, nowMs) {
  const target = Number(outSats || 0);
  if (!(target > 0)) return null;
  for (const o of ORDERS.values()) {
    if (!o || Number(o.amount_sats || 0) !== target) continue;
    if (o.status === 'expired' || Number(nowMs || Date.now()) >= Number(o.expires_at_ms || 0)) return o;
  }
  return null;
}
function lateSettleAllowed(order, nowMs) {
  if (!ACCEPT_LATE_PAY || !order || !order.expires_at_ms) return false;
  const expiredBy = Number(nowMs || Date.now()) - Number(order.expires_at_ms || 0);
  return expiredBy >= 0 && expiredBy <= ORDER_TTL_MS;
}
function paymentProviderRefs(order) {
  if (!order) return [];
  if (Array.isArray(order.provider_refs) && order.provider_refs.length) return order.provider_refs.filter(Boolean);
  if (order.provider_settle && order.provider_settle.providerRef) return [order.provider_settle.providerRef];
  return (order.txids || []).filter(Boolean);
}
function isBtcPaidOrder(order) {
  const via = String((order && order.paid_via) || 'btc').toLowerCase();
  return via === 'btc' || via === 'bitcoin' || via === 'onchain';
}
function proofUrlForOrder(order, ref) {
  return ref && isBtcPaidOrder(order) ? `https://mempool.space/tx/${ref}` : null;
}
function recordPaymentException(fields) {
  const ex = Object.assign({
    txid: null,
    outSats: 0,
    closestOrderId: null,
    delta: null,
    createdAt: new Date().toISOString(),
  }, fields || {});
  if (!ex.txid) return null;
  PAYMENT_EXCEPTIONS.set(String(ex.txid), ex);
  try { fs.appendFileSync(EXCEPTIONS_FILE, JSON.stringify(ex) + '\n'); }
  catch (e) { console.warn('[commerce] exception persist error:', e.message); }
  try {
    const zac = require('../../backend/modules/zacAlertChannel');
    if (zac && typeof zac.sendTelegram === 'function') {
      Promise.resolve(zac.sendTelegram([
        '⚠️ *BTC payment exception*',
        ex.kind ? `Kind: \`${ex.kind}\`` : null,
        `Tx: \`${ex.txid}\``,
        `Observed: ${ex.outSats} sats`,
        ex.closestOrderId ? `Closest order: \`${ex.closestOrderId}\`` : 'No pending order within 5%',
        ex.delta != null ? `Delta: ${ex.delta} sats` : null,
      ].filter(Boolean).join('\n'))).catch(() => {});
    }
  } catch (_) { /* Telegram alerts are best-effort */ }
  return ex;
}
function isBitcoinTxid(value) {
  return /^[a-fA-F0-9]{64}$/.test(String(value || '').trim());
}

// ── Catalog diff tracking (first-seen timestamp per item id) ────────────────
function loadCatalogSeen() {
  try {
    if (fs.existsSync(CATALOG_SEEN_FILE)) {
      const data = JSON.parse(fs.readFileSync(CATALOG_SEEN_FILE, 'utf8'));
      for (const [id, ts] of Object.entries(data || {})) {
        if (typeof ts === 'number' && ts > 0) CATALOG_SEEN.set(id, ts);
      }
    }
  } catch {}
}
function persistCatalogSeen() {
  try {
    const obj = {};
    for (const [id, ts] of CATALOG_SEEN) obj[id] = ts;
    fs.writeFileSync(CATALOG_SEEN_FILE, JSON.stringify(obj));
  } catch {}
}
// Mark every catalog item with a first-seen timestamp (idempotent).
function recordCatalogItems(items) {
  if (!Array.isArray(items)) return 0;
  const now = Date.now();
  let added = 0;
  for (const it of items) {
    const id = it && it.id;
    if (!id || CATALOG_SEEN.has(id)) continue;
    CATALOG_SEEN.set(id, now);
    added++;
  }
  if (added > 0) persistCatalogSeen();
  return added;
}

// ── Crypto helpers (Ed25519 signing for entitlements) ───────────────────────
function getSigningKey() {
  try {
    if (global.__COMMERCE_SIGN_KEY__) return global.__COMMERCE_SIGN_KEY__;
    const keyFile = path.join(DATA_DIR, 'signing.pem');
    if (fs.existsSync(keyFile)) {
      global.__COMMERCE_SIGN_KEY__ = crypto.createPrivateKey(fs.readFileSync(keyFile));
      return global.__COMMERCE_SIGN_KEY__;
    }
    const kp = crypto.generateKeyPairSync('ed25519');
    fs.writeFileSync(keyFile, kp.privateKey.export({ type: 'pkcs8', format: 'pem' }), { mode: 0o600 });
    global.__COMMERCE_SIGN_KEY__ = kp.privateKey;
    return kp.privateKey;
  } catch { return null; }
}
function sign(obj) {
  try {
    const k = getSigningKey();
    if (!k) return null;
    return crypto.sign(null, Buffer.from(JSON.stringify(obj)), k).toString('base64');
  } catch { return null; }
}
// Public verify path — mirrors sign() exactly (Ed25519, canonical JSON body).
// Derives the public key from the same site signing key. Exported so the
// money-path integrity verifier (src/site/commerce-integrity.js) can validate
// entitlement signatures WITHOUT reimplementing or altering money logic.
function getVerifyKey() {
  try {
    const k = getSigningKey();
    if (!k) return null;
    return crypto.createPublicKey(k);
  } catch { return null; }
}
function verify(obj, signatureB64) {
  try {
    const pub = getVerifyKey();
    if (!pub || !signatureB64) return false;
    return crypto.verify(null, Buffer.from(JSON.stringify(obj)), pub, Buffer.from(String(signatureB64), 'base64'));
  } catch { return false; }
}
// Verify a persisted entitlement: the `.signature` field was appended AFTER
// sign() ran over the rest of the object, so we strip it and verify the
// remaining canonical body (same key order preserved by JSON round-trip).
function verifyEntitlement(ent) {
  if (!ent || typeof ent !== 'object') return false;
  const sig = ent.signature;
  if (!sig) return false;
  const rest = {};
  for (const key of Object.keys(ent)) {
    if (key === 'signature') continue;
    rest[key] = ent[key];
  }
  return verify(rest, sig);
}

// ── HTTP helpers ────────────────────────────────────────────────────────────
function httpJson(url, timeoutMs = 8000) {
  return new Promise((resolve) => {
    let settled = false;
    const finish = (result) => {
      if (settled) return;
      settled = true;
      resolve(result);
    };
    try {
      const u = new URL(url);
      const mod = u.protocol === 'https:' ? https : http;
      const req = mod.get(u, { timeout: timeoutMs, headers: { 'User-Agent': 'ZeusAI-Commerce/1.0' } }, (res) => {
        const chunks = [];
        res.on('data', (c) => chunks.push(c));
        res.on('end', () => {
          const body = Buffer.concat(chunks).toString('utf8');
          if (res.statusCode && res.statusCode >= 200 && res.statusCode < 300) {
            try { finish({ ok: true, data: JSON.parse(body) }); }
            catch { finish({ ok: true, data: body }); }
          } else {
            finish({ ok: false, status: res.statusCode, body });
          }
        });
        res.on('close', () => {
          if (!res.complete) finish({ ok: false, error: 'response_closed' });
        });
      });
      req.on('error', (e) => finish({ ok: false, error: String(e) }));
      req.on('timeout', () => {
        try { req.destroy(); } catch (_) {}
        finish({ ok: false, error: 'timeout' });
      });
    } catch (e) { finish({ ok: false, error: String(e) }); }
  });
}

async function httpJsonExplorer(pathname, timeoutMs = 8000) {
  let last = { ok: false, error: 'no_explorer' };
  for (const base of EXPLORER_BASES) {
    const r = await httpJson(`${base}${pathname.startsWith('/') ? pathname : '/' + pathname}`, timeoutMs);
    if (r && r.ok) return Object.assign({}, r, { explorer: base });
    last = r || last;
  }
  return last;
}

// ── Price oracle (multi-source, 5 min cache) ────────────────────────────────
const PRICE_CACHE = { usd: 0, eur: 0, fetchedAt: 0, source: 'none', liveUpdatedAt: 0 };
let __btcPriceRefreshInflight = null;

function _applySpotCacheToPriceCache() {
  try {
    const spot = global.__btcSpotCache;
    if (!spot) return null;
    const usd = Number(spot.usdPerBtc || spot.rate || 0);
    const age = Date.now() - Number(spot.fetchedAt || spot.ts || 0);
    if (!(usd > 0) || age >= 60_000) return null;
    PRICE_CACHE.usd = usd;
    PRICE_CACHE.eur = Number((usd * 0.93).toFixed(2));
    PRICE_CACHE.fetchedAt = Date.now();
    PRICE_CACHE.source = String(spot.source || 'btc-spot-cache');
    PRICE_CACHE.liveUpdatedAt = Number(spot.fetchedAt || spot.ts) || PRICE_CACHE.fetchedAt;
    return PRICE_CACHE;
  } catch (_) {
    return null;
  }
}

async function _refreshBtcPriceFromOracles(timeoutMs) {
  const ms = Math.max(200, Math.min(8000, Number(timeoutMs) || 8000));
  // Try mempool.space first (same infra we already use)
  let r = await httpJson(`${MEMPOOL_BASE}/v1/prices`, ms);
  if (r.ok && r.data && r.data.USD) {
    PRICE_CACHE.usd = Number(r.data.USD);
    PRICE_CACHE.eur = Number(r.data.EUR || (r.data.USD * 0.93));
    PRICE_CACHE.fetchedAt = Date.now();
    PRICE_CACHE.source = 'mempool.space';
    PRICE_CACHE.liveUpdatedAt = PRICE_CACHE.fetchedAt;
    return PRICE_CACHE;
  }
  // Fallback: coingecko
  r = await httpJson('https://api.coingecko.com/api/v3/simple/price?ids=bitcoin&vs_currencies=usd,eur', ms);
  if (r.ok && r.data && r.data.bitcoin && r.data.bitcoin.usd) {
    PRICE_CACHE.usd = Number(r.data.bitcoin.usd);
    PRICE_CACHE.eur = Number(r.data.bitcoin.eur || (r.data.bitcoin.usd * 0.93));
    PRICE_CACHE.fetchedAt = Date.now();
    PRICE_CACHE.source = 'coingecko';
    PRICE_CACHE.liveUpdatedAt = PRICE_CACHE.fetchedAt;
    return PRICE_CACHE;
  }
  // Keep accepting a recent live quote during transient oracle outages.
  if (PRICE_CACHE.usd > 0 && PRICE_CACHE.liveUpdatedAt > 0 && Date.now() - PRICE_CACHE.liveUpdatedAt < 30 * 60 * 1000) {
    return PRICE_CACHE;
  }
  // Last resort: static fallback
  if (PRICE_CACHE.usd === 0) {
    PRICE_CACHE.usd = PRICE_FALLBACK_USD;
    PRICE_CACHE.eur = PRICE_FALLBACK_USD * 0.93;
    PRICE_CACHE.source = 'fallback-static';
    PRICE_CACHE.fetchedAt = Date.now();
  }
  return PRICE_CACHE;
}

/**
 * @param {{ fast?: boolean }} [opts]
 *  fast: createOrder path — prefer shared __btcSpotCache / last-good PRICE_CACHE,
 *  oracle HTTP timeouts ≤1500ms, background refresh when returning stale-good.
 */
async function getBtcPrice(opts) {
  const fast = !!(opts && opts.fast);
  const oracleTimeout = fast ? 1500 : 8000;

  // Shared site spot cache (src/index.js getBtcUsdSpot) — same shape as shell reads.
  const fromSpot = _applySpotCacheToPriceCache();
  if (fromSpot) return fromSpot;

  if (Date.now() - PRICE_CACHE.fetchedAt < 5 * 60 * 1000 && PRICE_CACHE.usd > 0) return PRICE_CACHE;

  // Prefer last-good immediately if any usd>0 while refreshing in background.
  if (PRICE_CACHE.usd > 0) {
    if (!__btcPriceRefreshInflight) {
      __btcPriceRefreshInflight = _refreshBtcPriceFromOracles(oracleTimeout)
        .catch(() => PRICE_CACHE)
        .then((p) => { __btcPriceRefreshInflight = null; return p; });
    }
    return PRICE_CACHE;
  }

  // Cold path — block (with short timeout when fast).
  if (!__btcPriceRefreshInflight) {
    __btcPriceRefreshInflight = _refreshBtcPriceFromOracles(oracleTimeout)
      .catch(() => PRICE_CACHE)
      .then((p) => { __btcPriceRefreshInflight = null; return p; });
  }
  return __btcPriceRefreshInflight;
}
function reportQuoteReady(price, listUsd) {
  const usd = Number((listUsd * ((100 - BTC_DISCOUNT_PCT) / 100)).toFixed(2));
  const truth = require('../../backend/modules/btc-wallet-truth');
  return Boolean(truth.isInvoiceAllowed() && truth.invoiceOwnerBtc() === OWNER_BTC &&
    price?.usd > 0 && price.source !== 'fallback-static' && price.liveUpdatedAt > 0 &&
    Date.now() - price.liveUpdatedAt <= 30 * 60 * 1000 && requiredConfsForUsd(usd) >= 1);
}

function priceUnavailableForNewInvoices(price) {
  if (!price || typeof price !== 'object') return true;
  if (price.source !== 'fallback-static') return false;

  // A static fallback is best-effort degraded pricing, not an immediate hard stop
  // for a fresh invoice. It only becomes fail-closed once the fallback has gone
  // stale for a while and no live quote has refreshed. This keeps checkout alive
  // during transient outage windows while still preventing long-lived stale BTC
  // invoices from being created against an old quote.
  const fallbackAgeMs = Date.now() - (Number(price.fetchedAt || 0) || 0);
  const staleAfterMs = 30 * 60 * 1000;
  return fallbackAgeMs > staleAfterMs;
}

// ── Unique amount allocation ────────────────────────────────────────────────
function allocateUniqueAmount(baseSats) {
  // Try up to 50 random nonces (1..999 sats). Guarantees uniqueness among pending.
  for (let i = 0; i < 50; i++) {
    const nonce = 1 + Math.floor(Math.random() * 999);
    const amt = baseSats + nonce;
    if (!AMT_INDEX.has(amt)) return { amount_sats: amt, nonce };
  }
  // Fallback: +1 until free (still unique, tiny overpay)
  let amt = baseSats + 1000;
  while (AMT_INDEX.has(amt)) amt++;
  return { amount_sats: amt, nonce: amt - baseSats };
}

// ── Body reader ─────────────────────────────────────────────────────────────
function readBody(req, maxBytes = 64 * 1024) {
  return new Promise((resolve) => {
    let settled = false;
    let total = 0;
    const chunks = [];
    const done = (val) => {
      if (settled) return;
      settled = true;
      resolve(val);
    };
    req.on('data', (c) => {
      const buf = Buffer.isBuffer(c) ? c : Buffer.from(String(c), 'utf8');
      total += buf.length;
      if (total > maxBytes) {
        done({ _tooLarge: true });
        try { req.destroy(); } catch (_) {}
        return;
      }
      chunks.push(buf);
    });
    req.on('end', () => {
      try { done(JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}')); } catch { done({}); }
    });
    req.on('aborted', () => done({}));
    req.on('close', () => done({}));
    req.on('error', () => done({}));
  });
}
function readRawBody(req, maxBytes = 256 * 1024) {
  return new Promise((resolve) => {
    let settled = false;
    let total = 0;
    const chunks = [];
    const done = (val) => {
      if (settled) return;
      settled = true;
      resolve(val);
    };
    req.on('data', (c) => {
      const buf = Buffer.isBuffer(c) ? c : Buffer.from(String(c), 'utf8');
      total += buf.length;
      if (total > maxBytes) {
        done({ ok: false, tooLarge: true, buf: Buffer.alloc(0) });
        try { req.destroy(); } catch (_) {}
        return;
      }
      chunks.push(buf);
    });
    req.on('end', () => done({ ok: true, buf: Buffer.concat(chunks) }));
    req.on('aborted', () => done({ ok: false, aborted: true, buf: Buffer.alloc(0) }));
    req.on('close', () => done({ ok: false, closed: true, buf: Buffer.alloc(0) }));
    req.on('error', () => done({ ok: false, error: true, buf: Buffer.alloc(0) }));
  });
}
const SEEN_STRIPE_EVENTS = new Set();
const SEEN_PADDLE_EVENTS = new Set();
const SEEN_LEMON_EVENTS = new Set();
function _recordRailTelemetry(railId, ok, latencyMs, detail) {
  try {
    const asri = require('../../backend/modules/autonomous-runtime-immunity');
    if (asri && typeof asri.recordRailProbe === 'function') {
      asri.recordRailProbe(railId, { ok: !!ok, latencyMs: Number(latencyMs || 0), detail: String(detail || '') });
    }
    if (!ok && asri && typeof asri.recordFriction === 'function') {
      asri.recordFriction({ route: '/api/order/' + railId, statusCode: 502, latencyMs: Number(latencyMs || 0), category: 'checkout', detail: String(detail || '') });
    }
  } catch (_) {}
}
function sendJson(res, code, obj, extraHeaders = {}) {
  const body = JSON.stringify(obj);
  res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Unicorn-Commerce': '1', ...extraHeaders });
  res.end(body);
}
function timingSafeEqHex(a, b) {
  try { const A = Buffer.from(a, 'hex'), B = Buffer.from(b, 'hex'); if (A.length !== B.length) return false; return crypto.timingSafeEqual(A, B); }
  catch { return false; }
}
function timingSafeEqStr(a, b) {
  try {
    const A = Buffer.from(String(a || ''), 'utf8');
    const B = Buffer.from(String(b || ''), 'utf8');
    if (!A.length || !B.length || A.length !== B.length) return false;
    return crypto.timingSafeEqual(A, B);
  } catch {
    return false;
  }
}
function resolveProviderSettleSecret() {
  const internal = String(process.env.INTERNAL_SETTLE_SECRET || '').trim();
  if (internal) return { expected: internal, internalOnly: true };
  const fallback = String(process.env.COMMERCE_ADMIN_SECRET || process.env.ADMIN_SECRET || process.env.ADMIN_TOKEN || '').trim();
  return { expected: fallback, internalOnly: false };
}

// ── Idempotency cache (24h, in-memory; #3 forward-only) ────────────────────
// Replays prior responses for repeat POST /api/checkout/create with the
// same Idempotency-Key. Keeps the cache bounded so a flood of unique keys
// cannot exhaust memory. Entries older than 24h are evicted lazily.
const _IDEMPOTENCY_TTL_MS = 24 * 60 * 60 * 1000;
const _IDEMPOTENCY_MAX = 5000;
const _IDEMPOTENCY = new Map(); // key -> { statusCode, body, ts }
function _idempotencyGet(key) {
  const entry = _IDEMPOTENCY.get(key);
  if (!entry) return null;
  if (Date.now() - entry.ts > _IDEMPOTENCY_TTL_MS) { _IDEMPOTENCY.delete(key); return null; }
  return entry;
}
function _idempotencySet(key, statusCode, body) {
  if (_IDEMPOTENCY.size >= _IDEMPOTENCY_MAX) {
    // Evict oldest 10% to keep amortized O(1).
    const drop = Math.ceil(_IDEMPOTENCY_MAX * 0.1);
    let i = 0;
    for (const k of _IDEMPOTENCY.keys()) { _IDEMPOTENCY.delete(k); if (++i >= drop) break; }
  }
  _IDEMPOTENCY.set(key, { statusCode, body, ts: Date.now() });
}

// ── Service resolution (from live snapshot OR full master catalog) ─────────
// Supports two ctx accessors so any service from `/api/catalog/master`
// (Vertical OS, Frontier F1-F12, Activation packages, Future R&D primitives,
// auto-discovered connector modules, …) becomes purchasable via sovereign BTC.
async function resolveService(ctx, serviceId) {
  // PRICE COHERENCE GUARANTEE (forward-only, 2026-06): the storefront shows
  // the dynamic-pricing engine's number (e.g. $77.69). The snapshot below
  // carries the STATIC catalog price (e.g. $499). If we quote the snapshot
  // price, the buyer sees one price on the card and a different one at
  // checkout — a conversion killer and a trust breach. So: whatever path
  // resolves the service, the CANONICAL live USD (same source as
  // /api/pricing/:id and the SSR cards) always wins when available.
  // RO: prețul de pe card = prețul din checkout, întotdeauna.
  const canonicalUsd = await (async () => {
    try {
      if (ctx && typeof ctx.canonicalUsd === 'function') {
        const v = Number(await ctx.canonicalUsd(serviceId));
        if (Number.isFinite(v) && v >= 0) return v;
      }
    } catch {}
    return null;
  })();
  const withCanonical = (svc) => {
    if (!svc) return svc;
    if (canonicalUsd != null && canonicalUsd > 0) {
      return Object.assign({}, svc, { price: canonicalUsd, price_list: Number(svc.price || 0) || undefined });
    }
    return svc;
  };
  // 1) Fast path: live snapshot (existing behavior, kept for backwards compat)
  try {
    if (ctx && typeof ctx.buildSnapshot === 'function') {
      const snap = ctx.buildSnapshot();
      const all = [].concat(snap.marketplace || [], snap.services || []).filter((s) => s && s.id);
      const hit = all.find((s) => String(s.id) === String(serviceId));
      if (hit) return withCanonical(hit);
    }
  } catch {}
  // 2) Master catalog path: any deliverable Unicorn can sell
  try {
    if (ctx && typeof ctx.resolveCatalogItem === 'function') {
      const item = await ctx.resolveCatalogItem(serviceId);
      if (item && item.id) {
        // Normalize to the shape resolveService callers expect (.name + .price)
        // Preserve honesty fields so createOrder can gate buyability.
        return withCanonical({
          id: item.id,
          name: item.title || item.name || item.id,
          title: item.title || item.name || item.id,
          price: Number(item.priceUsd != null ? item.priceUsd : (item.priceUSD != null ? item.priceUSD : (item.price || 0))),
          description: item.description || '',
          segment: item.segment || item.group || 'unicorn',
          group: item.group || item.tier || item.segment || 'unicorn',
          tier: item.tier || item.group || item.segment || '',
          kpi: item.kpi || '',
          demoOnly: item.demoOnly === true,
          synthetic: item.synthetic === true,
          autoPublished: item.autoPublished === true,
          requiresHumanFulfillment: item.requiresHumanFulfillment === true,
          preorderEligible: item.preorderEligible === true,
          billing: item.billing || undefined,
          fulfillmentRecipe: item.fulfillmentRecipe || item.recipe || item.deliveryRecipe,
          inputs: item.inputs || [],
        });
      }
    }
  } catch {}
  // 3) Universal Payment Rails — virtual SKUs (dropship / social tips)
  try {
    const upr = require('../commerce/universal-payment-rails');
    if (upr && typeof upr.isVirtualSku === 'function' && upr.isVirtualSku(serviceId)) {
      const parsed = upr.parseVirtualSku(serviceId);
      const amountOverride = (ctx && ctx._amountUsdOverride != null)
        ? Number(ctx._amountUsdOverride)
        : null;
      let uscMatch = null;
      try {
        uscMatch = require('../../backend/modules/unicorn-sovereign-catalog').getById(serviceId);
      } catch (_) {}
      const title = (ctx && ctx._virtualTitle)
        || (uscMatch && uscMatch.title)
        || (parsed && parsed.prefix === 'dropship' ? ('Dropship · ' + (parsed.id || 'product'))
          : (parsed && parsed.prefix === 'academy' ? ('ZeusAI Verifiable Academy · ' + (parsed.id || 'membership'))
            : (parsed && parsed.prefix === 'unicorn' ? ('ZeusAI Unicorn · ' + (parsed.id || 'bundle'))
              : (parsed && (parsed.prefix === 'social-tip' || parsed.prefix === 'tip')
                ? ('Social tip · ' + (parsed.id || 'creator'))
                : (parsed && parsed.prefix === 'custom' ? 'Custom order' : serviceId)))));
      let price = (Number.isFinite(amountOverride) && amountOverride > 0)
        ? amountOverride
        : (uscMatch && Number(uscMatch.priceUsd) > 0 ? Number(uscMatch.priceUsd) : 0);
      if (!(price > 0) && parsed && parsed.prefix === 'academy') {
        const subKey = String(parsed.id || '').toLowerCase();
        if (subKey.startsWith('enterprise')) price = subKey.includes('annual') ? 2691 : 299;
        else if (subKey.startsWith('pro')) price = subKey.includes('annual') ? 891 : 99;
        else if (subKey.startsWith('starter')) price = subKey.includes('annual') ? 261 : 29;
        else if (subKey.startsWith('team')) price = 199;
        else price = 29;
      }
      if (!(price > 0)) return null;
      let demoOnly = false;
      let dispatchable = parsed && (parsed.prefix === 'social-tip' || parsed.prefix === 'tip' || parsed.prefix === 'academy' || parsed.prefix === 'unicorn') ? true : undefined;
      let type = parsed && parsed.prefix === 'dropship' ? 'physical' : 'digital';
      if (parsed && (parsed.prefix === 'dropship' || parsed.prefix === 'ds')) {
        try {
          const product = upr.lookupDropshipProduct ? upr.lookupDropshipProduct(parsed.id) : null;
          if (product) {
            demoOnly = product.demoOnly === true;
            dispatchable = product.dispatchable === true;
            if (product.title) {
              // prefer live product title when amount override is used
            }
          } else {
            demoOnly = false;
            dispatchable = false;
          }
        } catch (_) {
          dispatchable = false;
        }
      }
      return withCanonical({
        id: serviceId,
        name: title,
        title,
        price,
        description: 'Universal multi-rail checkout (BTC · PayPal · NOWPayments)',
        segment: parsed && parsed.prefix === 'dropship' ? 'dropship' : 'social-tip',
        group: parsed && parsed.prefix === 'dropship' ? 'dropship' : 'social-tip',
        tier: 'instant',
        type,
        niche: parsed && parsed.prefix === 'dropship' ? 'dropship' : undefined,
        demoOnly,
        dispatchable,
        synthetic: false,
        virtualSku: true,
        fulfillmentRecipe: parsed && parsed.prefix === 'dropship' ? 'dropship-physical' : 'social-tip',
      });
    }
  } catch (_) { /* fall through */ }
  try {
    const row = require('../commerce/money-catalog').byId(serviceId);
    if (row && Number(row.priceUSD) > 0) {
      return withCanonical({
        id: row.id,
        name: row.title,
        title: row.title,
        price: row.priceUSD,
        description: row.description,
        segment: row.group,
        group: row.group,
        tier: row.tier,
        kpi: row.kpi || '',
        demoOnly: false,
        synthetic: false,
        autoPublished: false,
        preorderEligible: row.preorderEligible === true,
        billing: row.billing || undefined,
      });
    }
  } catch (_) { /* unknown id */ }
  return null;
}

// ── Order creation ──────────────────────────────────────────────────────────
// Sovereign discount applied to ALL BTC checkouts ("Pay with BTC, save 10%").
// Configurable via COMMERCE_BTC_DISCOUNT_PCT; default 10%. Strictly additive
// price reduction — never increases the quoted amount.
const BTC_DISCOUNT_PCT = Math.max(0, Math.min(50, +(process.env.COMMERCE_BTC_DISCOUNT_PCT || 10)));
// Pre-order discount (percent of full price the buyer pays now). E.g. 30 means
// pay 30% now, lock the future-primitive at this price for COMMERCE_PREORDER_DAYS.
const PREORDER_PCT  = Math.max(5, Math.min(90, +(process.env.COMMERCE_PREORDER_PCT  || 30)));
const PREORDER_DAYS = Math.max(7, Math.min(3650, +(process.env.COMMERCE_PREORDER_DAYS || 365)));

// ── Input validation + conversion funnel (forward-only) ─────────────────────
// Simple, permissive email check (empty email stays allowed — email is
// optional for sovereign BTC checkout). serviceId is sanitized to a safe id
// charset before it is ever used to resolve/allocate an order.
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const _commerceFunnel = { create: 0, open: 0, paid: 0 };
const FUNNEL_URL = (process.env.UNICORN_BACKEND_INTERNAL_URL || 'http://127.0.0.1:3000').replace(/\/+$/, '') + '/api/analytics/funnel';
// Fire-and-forget conversion event to the backend funnel. Never throws, never
// blocks the checkout path; a dead backend simply drops the beacon.
function _fireFunnel(event, extra) {
  try {
    if (event === 'checkout_create') _commerceFunnel.create++;
    else if (event === 'checkout_open') _commerceFunnel.open++;
    else if (event === 'checkout_paid') _commerceFunnel.paid++;
    if (typeof fetch !== 'function') return;
    fetch(FUNNEL_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(Object.assign({ event, source: 'sovereign' }, extra || {})),
      signal: AbortSignal.timeout(1500),
    }).catch(() => {});
  } catch (_) { /* funnel is best-effort only */ }
}

async function createOrder(ctx, input) {
  const { qty = 1, currency = 'USD', preorder = false } = input || {};
  // Sanitize serviceId to a safe id charset before any resolution/allocation.
  const serviceId = String((input && (input.serviceId || input.plan || input.service_id)) || '').trim().slice(0, 128).replace(/[^\w.:-]/g, '');
  if (!serviceId) return { error: 'serviceId_required', status: 400 };

  // Immortality Continuum — Commerce Pressure Gate (fail-closed under disk/RAM critical)
  try {
    const cpg = require('../commerce/commerce-pressure-gate');
    const pressure = cpg.assess();
    if (pressure && pressure.commerceBlocked) {
      return cpg.refusePayload(pressure);
    }
  } catch (_) { /* gate best-effort; buyability still applies */ }

  // Email is optional; if present it must look like an email. Normalize first.
  const email = String((input && input.email) || '').trim().toLowerCase().slice(0, 254);
  if (email && !EMAIL_RE.test(email)) return { error: 'invalid_email', status: 400 };
  // Affiliate / referral attribution from storefront ?ref= (Godmode Completion OS).
  const affiliateRef = String((input && (input.ref || input.affiliateRef || (input.affiliate && input.affiliate.ref))) || '')
    .trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '').slice(0, 32) || null;
  // Referral codes are honoured only if they already exist in the DB.
  // Never auto-register a client-supplied ?ref= at checkout.

  // Virtual SKUs:
  //   - dropship / social-tip / tip / custom carry client-quoted amountUsd.
  //   - priced `unicorn:*` and `academy:*` SKUs ALWAYS enforce authoritative server-side pricing
  //     (preventing client-side $1.00 price tampering), and `unicorn:bundle-*` requires a valid
  //     HMAC-SHA256 sealed `bundleToken` so ASPE provisions every bundled module.
  let amountUsdOverride = null;
  let sealedBundleIds = null;
  let canonicalVirtualTitle = null;
  try {
    const upr = require('../commerce/universal-payment-rails');
    if (upr && upr.isVirtualSku(serviceId)) {
      const lowerSvc = String(serviceId || '').trim().toLowerCase();
      const isPricedSovereignVirtual = lowerSvc.startsWith('unicorn:') || lowerSvc.startsWith('academy:');
      if (isPricedSovereignVirtual) {
        const usc = require('../../backend/modules/unicorn-sovereign-catalog');
        if (lowerSvc.startsWith('unicorn:bundle-')) {
          const bTok = input && (input.bundleToken || (input.meta && input.meta.bundleToken));
          const verified = usc.verifyBundleToken(bTok);
          if (!verified.ok) {
            return { error: 'invalid_bundle_token', detail: verified.error, status: 400 };
          }
          amountUsdOverride = Number(verified.payload.finalUsd);
          sealedBundleIds = verified.payload.bundleIds;
          canonicalVirtualTitle = `ZeusAI Autonomous Bundle (${sealedBundleIds.length} modules)`;
        } else {
          const canon = usc.resolveCanonicalPricedVirtualUsd(serviceId, { hasRef: Boolean(affiliateRef) });
          if (canon && canon.priceUsd > 0) {
            amountUsdOverride = canon.priceUsd;
            canonicalVirtualTitle = canon.title;
          }
        }
      } else {
        const parsedVirt = upr.parseVirtualSku(serviceId);
        const prefix = parsedVirt && parsedVirt.prefix;
        if (prefix === 'dropship' || prefix === 'ds') {
          // Server catalog price only — client amount is ignored.
          const product = upr.lookupDropshipProduct(parsedVirt.id);
          const serverPrice = Number(product && (product.priceUsd != null ? product.priceUsd : product.retailUsd));
          if (!(serverPrice > 0)) {
            return { error: 'dropship_price_unavailable', serviceId, status: 409 };
          }
          amountUsdOverride = Math.round(serverPrice * 100) / 100;
          canonicalVirtualTitle = (product && product.title) || canonicalVirtualTitle;
        } else if (prefix === 'custom') {
          // Custom amounts require an owner-signed, expiring token.
          const tok = input && (input.customToken || (input.meta && input.meta.customToken));
          const verified = upr.verifyCustomInvoiceToken(tok);
          if (!verified.ok) {
            return { error: 'custom_token_required', detail: verified.error, serviceId, status: 403 };
          }
          amountUsdOverride = verified.amountUsd;
        } else if (prefix === 'social-tip' || prefix === 'tip') {
          // Tips are donations: the giver chooses the amount and receives
          // no service entitlement in return.
          const rawAmt = input && (input.amountUsd != null ? input.amountUsd : input.amount);
          const n = Number(rawAmt);
          if (Number.isFinite(n) && n >= 1 && n <= 100000) amountUsdOverride = Math.round(n * 100) / 100;
        } else {
          return { error: 'virtual_sku_not_priced', serviceId, status: 422 };
        }
      }
    }
  } catch (_) { /* ignore */ }
  if (amountUsdOverride != null) {
    ctx = Object.assign({}, ctx || {}, {
      _amountUsdOverride: amountUsdOverride,
      _virtualTitle: canonicalVirtualTitle || String((input && (input.title || input.serviceName)) || '').slice(0, 160) || undefined,
    });
  }

  const svc = await resolveService(ctx, serviceId);
  if (!svc) return { error: 'service_not_found', serviceId, status: 404 };

  // Commerce Reality OS — refuse invoices for non-deliverable / contact-only SKUs.
  // Buy Immortal OS: fail-closed — never mint when buyability cannot be assessed.
  let buyability = {
    buyable: false,
    mode: 'unavailable',
    reason: 'buyability_module_unavailable',
    ctaHref: '/services',
  };
  try {
    const commerceBuyability = require('../commerce/commerce-buyability');
    buyability = commerceBuyability.assessBuyability(svc);
  } catch (err) {
    return {
      error: 'service_not_buyable',
      reason: 'buyability_fail_closed',
      mode: 'unavailable',
      contactHref: '/services',
      serviceId,
      status: 503,
      detail: String(err && err.message || err).slice(0, 160),
    };
  }
  if (!buyability.buyable) {
    const status = buyability.mode === 'contact' ? 409 : 404;
    return {
      error: buyability.mode === 'contact' ? 'contact_required' : 'service_not_buyable',
      reason: buyability.reason,
      mode: buyability.mode,
      contactHref: buyability.ctaHref || '/enterprise#enterprise-contact',
      serviceId,
      status,
    };
  }
  try {
    const integrity = require('../commerce/service-integrity');
    const proof = integrity.proofFor(serviceId);
    if (proof.onShelf && !proof.pass) {
      return {
        error: 'service_not_deliverable',
        reason: (proof.failures && proof.failures[0]) || 'delivery_disagrees',
        serviceId,
        status: 409,
      };
    }
  } catch (err) {
    return {
      error: 'service_not_deliverable',
      reason: 'integrity_unavailable',
      serviceId,
      status: 503,
      detail: String(err && err.message || err).slice(0, 160),
    };
  }
  // Preorder (-70%) only for server-marked preorderEligible SKUs (catalog
  // flag or COMMERCE_PREORDER_SKUS allowlist). Client preorder:true alone
  // must never discount a regular service.
  if (preorder) {
    const allow = String(process.env.COMMERCE_PREORDER_SKUS || '').split(',').map((x) => x.trim()).filter(Boolean);
    const eligible = svc.preorderEligible === true || allow.includes(serviceId);
    if (!eligible) return { error: 'preorder_not_eligible', serviceId, status: 400 };
  }
  // Email is optional at invoice mint time (restores one-click Buy → BTC QR).
  // Buyers can attach a delivery email on /checkout/:orderId if they skipped it.

  const buyerInputs = (input && input.inputs && typeof input.inputs === 'object' && !Array.isArray(input.inputs))
    ? input.inputs
    : {};
  if ((serviceId === 'instant-website-audit' || serviceId === 'website-audit')
    && buyerInputs.url != null && String(buyerInputs.url).trim()) {
    let norm = null;
    try { norm = require('../commerce/audit-scan').normalizePublicUrl(buyerInputs.url); } catch (_) { norm = null; }
    if (!norm || !norm.ok) {
      return {
        error: 'audit_url_rejected',
        reason: (norm && norm.reason) || 'invalid_url',
        serviceId,
        status: 400,
      };
    }
    buyerInputs.url = norm.url;
  }
  const brief = String((input && input.brief) || buyerInputs.brief || '').trim().slice(0, 4000);

  // Optional server-verified multi-item bundle (2..6 services: -15% on 2, -20% on 3+)
  const rawBundleList = Array.isArray(input && input.bundleIds) ? input.bundleIds : [];
  const normalizedBundleIds = Array.from(new Set(
    [serviceId].concat(
      rawBundleList.map((b) => String(b || '').trim().replace(/[^\w.:-]/g, '').slice(0, 128)).filter(Boolean)
    )
  )).slice(0, 6);
  const isBundle = normalizedBundleIds.length >= 2;
  // H3: preorder deposit never leaks into a bundle. The two are mutually
  // exclusive — a preorder applies to a single eligible SKU only.
  if (preorder && isBundle) {
    return { error: 'preorder_bundle_exclusive', serviceId, status: 400 };
  }
  let bundleItems = null;
  let bundleDiscountPct = 0;
  let bundleListTotalUsd = 0;
  let bundleDiscountedUsd = 0;
  let bundleRequiresHuman = buyability.mode === 'reserve' || svc.requiresHumanFulfillment === true;
  if (isBundle) {
    if (amountUsdOverride != null) {
      return { error: 'bundle_virtual_sku_unsupported', serviceId, status: 400 };
    }
    const primaryPrice = svc.price != null ? Number(svc.price) : 0;
    if (!(primaryPrice > 0)) return { error: 'service_not_priced', serviceId, status: 409 };
    bundleItems = [{ id: serviceId, name: svc.name || svc.title || serviceId, listPriceUsd: primaryPrice, billing: svc.billing, tier: svc.tier, group: svc.group }];
    for (let bi = 1; bi < normalizedBundleIds.length; bi++) {
      const bid = normalizedBundleIds[bi];
      const bsvc = await resolveService(ctx, bid);
      if (!bsvc) return { error: 'service_not_found', serviceId: bid, status: 404 };
      let bBuy = { mode: 'buy', buyable: true };
      try {
        const cb = require('../commerce/commerce-buyability');
        bBuy = cb.assessBuyability(bsvc);
      } catch (_) {}
      if (!bBuy || !bBuy.buyable) {
        return { error: bBuy && bBuy.mode === 'contact' ? 'contact_required' : 'service_not_buyable', serviceId: bid, status: 409 };
      }
      try {
        const si = require('../commerce/service-integrity');
        const bp = si.proofFor(bid);
        if (bp && bp.ok === false) return { error: 'service_integrity_refused', serviceId: bid, status: 409 };
      } catch (_) {}
      const bPrice = bsvc.price != null ? Number(bsvc.price) : 0;
      if (!(bPrice > 0)) return { error: 'service_not_priced', serviceId: bid, status: 409 };
      if (bBuy.mode === 'reserve' || bsvc.requiresHumanFulfillment === true) bundleRequiresHuman = true;
      bundleItems.push({ id: bid, name: bsvc.name || bsvc.title || bid, listPriceUsd: bPrice, billing: bsvc.billing, tier: bsvc.tier, group: bsvc.group });
    }
    bundleListTotalUsd = Number(bundleItems.reduce((acc, it) => acc + it.listPriceUsd, 0).toFixed(2));
    bundleDiscountPct = bundleItems.length >= 3 ? 20 : 15;
    bundleDiscountedUsd = Number((bundleListTotalUsd * (1 - bundleDiscountPct / 100)).toFixed(2));
  }

  let unitFull = isBundle ? bundleDiscountedUsd : (svc.price != null ? Number(svc.price) : 0);
  if (!isBundle && amountUsdOverride != null) unitFull = amountUsdOverride;
  // Undiscounted list unit for the payable-floor test (price lock and
  // referral discounts below must not lower the floor reference).
  const listUnitUsd = isBundle ? bundleListTotalUsd : unitFull;
  // Pre-orders pay only PREORDER_PCT of full price; BTC rail gets BTC_DISCOUNT_PCT.
  // PayPal / NOW / dropship quoted totals skip the BTC discount (exact amount).
  const isPreorder = !!preorder;
  const preorderFactor = isPreorder ? (PREORDER_PCT / 100) : 1;
  let skipBtcDiscount = false;
  try {
    const upr = require('../commerce/universal-payment-rails');
    const isVirt = !!(upr && upr.isVirtualSku(serviceId));
    const explicitBtcRail = /^(btc|bitcoin)$/i.test(String((input && input.rail) || ''));
    const isUnicornOrAcademy = /^(unicorn:|academy:)/i.test(String(serviceId || ''));
    skipBtcDiscount = isVirt && !(isUnicornOrAcademy && explicitBtcRail);
  } catch (_) { /* ignore */ }
  if (input && (input.skipBtcDiscount === true
    || /^(paypal|nowpayments|now|card)$/i.test(String(input.rail || '')))) {
    skipBtcDiscount = true;
  }
  const btcFactor = skipBtcDiscount ? 1 : ((100 - BTC_DISCOUNT_PCT) / 100);
  let unit      = Number((unitFull * preorderFactor * btcFactor).toFixed(2));
  const q = Math.max(1, Math.min(100, Number(qty) || 1));
  let subtotalFiat = Number((unit * q).toFixed(2));
  if (!(subtotalFiat > 0)) return { error: 'service_not_priced', status: 409 };
  let commercialRef = null;
  try {
    const commercial = require('../../backend/modules/commercial-layer');
    const locked = commercial.validLock(input && input.clientIp, serviceId);
    if (!isBundle && locked && locked.locked_price_usd > 0 && amountUsdOverride == null) {
      // The lock pins the list USD; the BTC discount still applies on
      // the Bitcoin rail (btcFactor is 1 when the rail/virtual-SKU
      // rules already skipped it). Previously the lock silently
      // charged the full list price in BTC.
      unitFull = Number(locked.locked_price_usd);
      unit = Number((unitFull * preorderFactor * btcFactor).toFixed(2));
      subtotalFiat = Number((unit * q).toFixed(2));
    }
    const refCode = affiliateRef;
    let blockCouponStack = false;
    try {
      const floorsGuard = require('../commerce/pricing-floors');
      blockCouponStack = isBundle
        ? bundleItems.some((it) => floorsGuard.isCouponStackBlocked(it))
        : floorsGuard.isCouponStackBlocked({ id: serviceId, billing: svc.billing, tier: svc.tier, group: svc.group, usesLlm: svc.usesLlm, manualWork: svc.manualWork });
    } catch (_) { blockCouponStack = false; }
    if (!blockCouponStack) {
      const adj = commercial.previewReferral(refCode, subtotalFiat, email);
      if (adj && adj.valid) {
        subtotalFiat = adj.discountedUsd;
        commercialRef = adj.code;
      } else if (refCode && !(adj && adj.selfReferral)) {
        // Referral discount only for legitimately ISSUED codes: tracking-only
        // codes minted by the public ?ref= tracker (issued=0, discount_pct=0)
        // are attribution-only and never honoured at checkout. Self-referral
        // (code owner == buyer) never discounts.
        try {
          const row = require('../commerce/referral-engine-real').lookupCode(refCode);
          const owner = String((row && row.owner_email) || '').trim().toLowerCase();
          if (row && row.active && row.issued && Number(row.discount_pct) > 0
            && !(email && owner && email === owner)) {
            const pct = Math.max(0, Math.min(50, Number(row.discount_pct) || 0));
            subtotalFiat = Number((subtotalFiat * (100 - pct) / 100).toFixed(2));
            commercialRef = row.code;
          }
        } catch (_) {}
      }
    }
  } catch (_) { /* checkout keeps the shelf amount when the commercial layer is absent */ }

  // H4: final payable floor. Whatever stack applied above (bundle + BTC +
  // referral + price lock), a non-preorder order never pays below its
  // category floor / 40% total-discount cap. Tips and owner-signed custom
  // invoices are exempt (amount is chosen/signed, no entitlement discount).
  let pricingFloor = null;
  try {
    const exempt = /^(social-tip|tip|custom):/i.test(serviceId);
    if (!exempt && !isPreorder && listUnitUsd > 0) {
      const floors = require('../commerce/pricing-floors');
      const items = isBundle
        ? bundleItems.map((it) => ({ id: it.id, listUsd: it.listPriceUsd, billing: it.billing, tier: it.tier, group: it.group }))
        : [{ id: serviceId, listUsd: listUnitUsd, billing: svc.billing, tier: svc.tier, group: svc.group }];
      const enforced = floors.enforcePayableFloor({
        items, qty: q, payableUsd: subtotalFiat, preorder: isPreorder,
        couponStacked: Boolean(commercialRef),
      });
      pricingFloor = {
        floorUsd: enforced.floorUsd,
        listTotalUsd: enforced.listTotalUsd,
        capped: enforced.capped,
      };
      if (enforced.capped) subtotalFiat = enforced.payableUsd;
    }
  } catch (_) { return { error: 'pricing_floor_unavailable', serviceId, status: 503 }; }

  let wallet = OWNER_BTC;
  try {
    const truth = require('../../backend/modules/btc-wallet-truth');
    if (!truth.isInvoiceAllowed()) return truth.refusePayload();
    wallet = truth.invoiceOwnerBtc() || OWNER_BTC;
  } catch (_) { /* keep OWNER_BTC */ }

  const price = await getBtcPrice({ fast: true });
  if (serviceId.startsWith('project-report:') && (wallet !== OWNER_BTC || !reportQuoteReady(price, unitFull))) {
    return { error: 'report_payment_unavailable', status: 503 };
  }
  if (priceUnavailableForNewInvoices(price)) { _metricInc('price_oracle_fail'); return { error: 'price_oracle_unavailable', status: 503 }; }
  // Currency truth: catalog prices are USD. A EUR order must be converted
  // through the oracle cross-rate (EUR per USD = price.eur / price.usd) so the
  // buyer is not charged the USD number labeled as EUR; any other currency is
  // refused instead of being silently mislabeled.
  // RO: prețul din catalog e USD — EUR se convertește la rata reală a oracolului,
  // orice altă monedă e refuzată, nu etichetată greșit.
  const orderCurrency = String(currency || 'USD').toUpperCase();
  if (orderCurrency !== 'USD' && orderCurrency !== 'EUR') {
    return { error: 'currency_not_supported', status: 400 };
  }
  const fiatPerBtc = orderCurrency === 'EUR' ? price.eur : price.usd;
  if (!(fiatPerBtc > 0)) { _metricInc('price_oracle_fail'); return { error: 'price_oracle_unavailable', status: 503 }; }
  if (orderCurrency === 'EUR') {
    if (!(price.usd > 0 && price.eur > 0)) { _metricInc('price_oracle_fail'); return { error: 'price_oracle_unavailable', status: 503 }; }
    const eurPerUsd = price.eur / price.usd;
    unit = Number((unit * eurPerUsd).toFixed(2));
    subtotalFiat = Number((subtotalFiat * eurPerUsd).toFixed(2));
  }

  const baseSats = Math.max(1000, Math.round((subtotalFiat / fiatPerBtc) * 1e8)); // dust floor 1000 sat
  const alloc = allocateUniqueAmount(baseSats);
  const amountBtc = Number((alloc.amount_sats / 1e8).toFixed(8));

  const orderId = 'ord_' + crypto.randomBytes(9).toString('hex');
  const accessToken = 't_' + crypto.randomBytes(16).toString('hex');
  const nowMs = Date.now();
  const validUntilIso = isPreorder
    ? new Date(nowMs + PREORDER_DAYS * 24 * 3600 * 1000).toISOString()
    : null;
  const order = {
    orderId,
    serviceId,
    serviceName: isBundle
      ? ('Bundle (' + bundleItems.length + '): ' + bundleItems.map((it) => it.name).join(' + ')).slice(0, 160)
      : (svc.name || svc.title || serviceId),
    qty: q,
    currency: orderCurrency,
    unit_price_fiat: unit,
    unit_price_full_fiat: unitFull,
    subtotal_fiat: subtotalFiat,
    btc_discount_pct: BTC_DISCOUNT_PCT,
    preorder: isPreorder,
    preorder_pct: isPreorder ? PREORDER_PCT : null,
    valid_until: validUntilIso,
    btc_price_at_quote: fiatPerBtc,
    price_source: price.source,
    amount_sats: alloc.amount_sats,
    amount_btc: amountBtc,
    nonce: alloc.nonce,
    receive_address: wallet,
    bip21: `bitcoin:${wallet}?amount=${amountBtc.toFixed(8)}&label=${encodeURIComponent('ZeusAI ' + orderId)}&message=${encodeURIComponent(svc.name || serviceId)}`,
    checkout_url: `${OWNER_DOMAIN}/checkout/${orderId}`,
    status_url:   `${OWNER_DOMAIN}/api/order/${orderId}/status`,
    // Served under /checkout/ (nginx ^~ /checkout/ → site). /api/checkout/*/qr.svg
    // is swallowed by generic ^~ /api/ → backend HTML, so keep QR off /api/.
    qr_url:       `${OWNER_DOMAIN}/checkout/${orderId}/qr.svg`,
    buyer: {
      email: String(email || '').slice(0, 200),
      inputs: buyerInputs,
    },
    meta: {
      brief: brief || undefined,
      inputs: buyerInputs,
      shipping: (input && input.shipping && typeof input.shipping === 'object') ? input.shipping : undefined,
      quoteId: (input && (input.quoteId || (input.quote && input.quote.id))) || undefined,
      dropshipProductId: (function () {
        try {
          const upr = require('../commerce/universal-payment-rails');
          const p = upr && upr.parseVirtualSku(serviceId);
          return (p && (p.prefix === 'dropship' || p.prefix === 'ds')) ? p.id : undefined;
        } catch (_) { return undefined; }
      })(),
      socialTipTarget: (function () {
        try {
          const upr = require('../commerce/universal-payment-rails');
          const p = upr && upr.parseVirtualSku(serviceId);
          return (p && (p.prefix === 'social-tip' || p.prefix === 'tip')) ? p.id : undefined;
        } catch (_) { return undefined; }
      })(),
      rail: (input && input.rail) || undefined,
      buyMode: buyability.mode,
      requiresHumanFulfillment: bundleRequiresHuman,
      bundleIds: isBundle ? normalizedBundleIds : (sealedBundleIds || undefined),
      bundle: isBundle ? {
        itemCount: bundleItems.length,
        discountPct: bundleDiscountPct,
        listTotalUsd: bundleListTotalUsd,
        discountedUsd: bundleDiscountedUsd,
        savingsUsd: Number((bundleListTotalUsd - bundleDiscountedUsd).toFixed(2)),
        items: bundleItems,
      } : undefined,
      affiliateRef: affiliateRef || undefined,
      pricingFloor: pricingFloor || undefined,
      commercialRef: commercialRef || undefined,
      growthExperiment: (function () {
        const g = input && (input.growthExperiment || (input.cg_exp && input.cg_var ? { experimentId: input.cg_exp, variantId: input.cg_var } : null));
        if (!g || typeof g !== 'object') return undefined;
        const expId = String(g.experimentId || '').trim().slice(0, 64);
        const varId = String(g.variantId || '').trim().slice(0, 64);
        return (expId && varId) ? { experimentId: expId, variantId: varId } : undefined;
      })(),
      dial: (function () {
        try {
          const damc = require('../commerce/dial-attributed-money-continuum');
          return damc.extractDial(input) || undefined;
        } catch (_) {
          const d = String((input && (input.dial || input.utm_content)) || '').trim().toUpperCase();
          return d.startsWith('UDIAL-') ? d : undefined;
        }
      })(),
    },
    affiliate: affiliateRef ? { ref: affiliateRef, split: 0.1 } : null,
    buy_mode: buyability.mode,
    access_token: accessToken,
    status: 'pending',
    created_at: new Date(nowMs).toISOString(),
    expires_at: new Date(nowMs + ORDER_TTL_MS).toISOString(),
    expires_at_ms: nowMs + ORDER_TTL_MS,
    paid_at: null,
    txids: [],
    confirmations: 0,
    provider: { name: OWNER_NAME, domain: OWNER_DOMAIN, did: `did:web:${OWNER_DOMAIN.replace(/^https?:\/\//, '')}` },
  };
  order.signature = sign({
    orderId: order.orderId, serviceId: order.serviceId, amount_sats: order.amount_sats,
    receive_address: order.receive_address, created_at: order.created_at, expires_at: order.expires_at,
  });
  if (isBundle) {
    order.bundleIds = normalizedBundleIds;
    order.bundle = order.meta.bundle;
  }

  ORDERS.set(orderId, order);
  AMT_INDEX.set(order.amount_sats, orderId);
  // DAMC — attribute dial at mint time (before HTTP layer) so paid settle can re-attribute
  try {
    if (order.meta && order.meta.dial) {
      const damc = require('../commerce/dial-attributed-money-continuum');
      damc.attributeCreate(order, order.meta.dial);
    }
  } catch (_) { /* ignore */ }
  persistOrder(order);
  try {
    const cblos = require('../../backend/modules/commerce-bond-loop-os');
    cblos.recordBeat('checkout_create', {
      peer: 'site',
      serviceId,
      priceUsd: subtotalFiat,
      orderId,
    });
  } catch (_) { /* observe-only */ }
  try {
    const roadDesk = require('../commerce/roadmap-desk');
    roadDesk.noteConversion('/checkout');
    roadDesk.noteConversion('/services/' + String(serviceId || '').replace(/[^a-z0-9_-]/gi, '').slice(0, 80));
    roadDesk.markCheckoutOrdered(serviceId);
    const moduleName = input && (input.moduleName || (buyerInputs && buyerInputs.moduleName));
    if (moduleName) {
      order.meta = Object.assign({}, order.meta || {}, { moduleName: String(moduleName).trim().slice(0, 64) });
      persistOrder(order);
    }
  } catch (_) { /* conversion counter must not block checkout */ }
  // Canonical Settle Bridge — dual-write portal shadow off the create critical path.
  const orderForBridge = order;
  setImmediate(function () {
    try {
      const bridge = require('../commerce/canonical-settle-bridge');
      const b = bridge.bridgeCreate(orderForBridge);
      if (b && b.ok && b.portalOrderId) {
        orderForBridge.meta = Object.assign({}, orderForBridge.meta || {}, {
          portalOrderId: b.portalOrderId,
          portalCustomerId: b.customerId || undefined,
          settleBridge: 'CSB/1.0',
        });
        persistOrder(orderForBridge);
      }
    } catch (bridgeErr) {
      console.warn('[commerce] settle bridge create skipped:', bridgeErr && bridgeErr.message);
    }
  });
  _fireFunnel('checkout_create', { serviceId, value: subtotalFiat });
  _metricInc('orders_created');
  return { order, status: 201 };
}

/**
 * Mark a sovereign order paid from an alternate rail (PayPal / NOWPayments).
 * Idempotent. Keeps BTC watcher safe by releasing the sats amount index.
 */
function creditPaidModule(order) {
  try {
    const name = order && order.meta && order.meta.moduleName;
    if (!name || !order.orderId) return;
    require('../commerce/roadmap-desk').recordModuleSale(name, Number(order.subtotal_fiat || 0), order.orderId);
  } catch (_) { /* a share credit must not block a paid order */ }
}

function markOrderPaidFromProvider(orderId, proof) {
  const id = String(orderId || '').trim();
  const order = ORDERS.get(id);
  if (!order) return { ok: false, error: 'order_not_found' };
  if (order.status === 'paid') return { ok: true, duplicate: true, orderId: id, entitlement_id: order.entitlement_id || null };
  // Allow verified provider settlement on expired orders (e.g. slow crypto confirmation or
  // delayed PayPal capture) so verified paid funds are NEVER confiscated without delivery.
  if (order.status !== 'pending' && order.status !== 'expired') {
    return { ok: false, error: 'order_not_pending', status: order.status };
  }
  if (order.status === 'expired') {
    order.late_settled = true;
  }
  const provider = String((proof && proof.provider) || 'alt-rail').toLowerCase().slice(0, 32);
  const providerRef = String((proof && (proof.providerRef || proof.txid || proof.paymentId || proof.paypalOrderId)) || '').slice(0, 128);
  order.status = 'paid';
  order.paid_at = new Date().toISOString();
  order.paid_via = provider;
  const txids = (Array.isArray(order.txids) ? order.txids : []).filter(isBitcoinTxid);
  if (isBitcoinTxid(providerRef)) txids.push(providerRef);
  order.txids = Array.from(new Set(txids));
  if (providerRef && provider !== 'btc' && provider !== 'bitcoin' && !isBitcoinTxid(providerRef)) {
    const refs = Array.isArray(order.provider_refs) ? order.provider_refs.slice() : [];
    if (!refs.some((r) => r && r.provider === provider && r.ref === providerRef)) {
      refs.push({ provider, ref: providerRef, at: order.paid_at });
    }
    order.provider_refs = refs;
  }
  order.confirmations = Number((proof && proof.confirmations) != null ? proof.confirmations : 1);
  order.provider_settle = {
    provider,
    providerRef,
    at: order.paid_at,
    meta: (proof && proof.meta) || undefined,
  };
  try {
    const attribution = require('../commerce/invoice-attribution');
    attribution.stampPaid(order, { provider, providerRef });
  } catch (attrErr) {
    console.warn('[commerce] invoice attribution skipped:', attrErr && attrErr.message);
  }
  const entitlement = {
    entitlement_id: 'ent_' + crypto.randomBytes(9).toString('hex'),
    access_token: order.access_token,
    orderId: order.orderId,
    serviceId: order.serviceId,
    serviceName: order.serviceName,
    buyer: order.buyer,
    granted_at: new Date().toISOString(),
    valid_until: order.valid_until || null,
    preorder: !!order.preorder,
    scope: order.preorder ? 'preorder_reservation' : 'full',
    txid: providerRef || provider,
    amount_sats: order.amount_sats,
    paid_via: provider,
  };
  entitlement.signature = sign(entitlement);
  order.entitlement_id = entitlement.entitlement_id;
  persistEntitlement(entitlement);
  if (order.amount_sats) AMT_INDEX.delete(order.amount_sats);
  persistOrder(order);
  try {
    const buyerEmail = String((order.buyer && order.buyer.email) || '').trim().toLowerCase();
    const issued = require('../../backend/modules/commercial-layer').onConfirmedPayment({
      email: buyerEmail,
      offerId: order.serviceId,
      amountUsd: order.subtotal_fiat,
      amountBtc: order.amount_btc,
      orderId: order.orderId,
      refCode: order.meta && order.meta.commercialRef,
      mock: false,
    });
    if (issued && issued.referralCode) order.referralCode = issued.referralCode;
    if (!order.preorder && String(order.serviceId || '').toLowerCase().startsWith('academy:')) {
      try {
        const acadGrant = require('../../backend/modules/academy').activateFromCommerceOrder(order);
        if (acadGrant && acadGrant.ok) order.academyGrant = acadGrant;
      } catch (_) {}
    }
    try {
      const arre = require('../../backend/modules/autonomous-recurring-revenue-engine');
      if (arre && typeof arre.recordRealConversionOutcome === 'function') {
        arre.recordRealConversionOutcome({
          variantId: (order.meta && order.meta.conversionVariantId) || 'default',
          confirmedRevenueUsd: Number(order.subtotal_fiat || 0),
          serviceId: order.serviceId,
          orderId: order.orderId,
          rail: provider,
        });
      }
    } catch (_) {}
    try {
      const g = order.meta && order.meta.growthExperiment;
      if (g && g.experimentId && g.variantId) {
        require('../../backend/modules/cognitive-growth-optimizer').recordTelemetry({
          experimentId: g.experimentId,
          variantId: g.variantId,
          event: 'paid',
          amountUsd: Number(order.subtotal_fiat || 0),
        });
      }
    } catch (_) {}
    persistOrder(order);
  } catch (err) {
    console.warn('[commercial] order referral failed', err && err.message);
  }
  _metricInc('orders_paid');
  console.log('[commerce] PAID via ' + provider, order.orderId, 'service=' + order.serviceId, 'ref=' + providerRef);
  try {
    const affRef = (order.affiliate && order.affiliate.ref) || (order.meta && order.meta.affiliateRef);
    if (affRef) {
      const refEng = require('../commerce/referral-engine-real');
      const buyerEmail = String((order.buyer && order.buyer.email) || '').trim().toLowerCase();
      const red = refEng.recordRedemption({
        code: affRef,
        referredEmail: buyerEmail,
        orderId: order.orderId,
        amountUsd: Number(order.subtotal_fiat || 0),
      });
      order.affiliate = Object.assign({}, order.affiliate || {}, {
        ref: affRef,
        redemption: { ok: !!(red && red.ok), payoutUsd: red && red.payoutUsd, duplicate: !!(red && red.duplicate) },
      });
      persistOrder(order);
    }
  } catch (affErr) {
    console.warn('[commerce] affiliate redeem skipped:', affErr && affErr.message);
  }
  if (!order.preorder) creditPaidModule(order);
  try {
    const bridge = require('../commerce/canonical-settle-bridge');
    bridge.bridgePaid(order);
  } catch (_) { /* optional */ }
  try {
    const ppcos = require('../commerce/post-pay-closure-os');
    if (ppcos && typeof ppcos.onOrderPaid === 'function') {
      order.post_pay_closure = ppcos.onOrderPaid(order);
    }
  } catch (e) {
    console.warn('[commerce] post-pay closure skipped:', e && e.message);
  }
  if (!order.preorder) _fireDelivery(order);
  _fireFunnel('checkout_paid', { serviceId: order.serviceId, value: order.subtotal_fiat, provider });
  try {
    const kpiOs = require('../../backend/modules/autonomous-kpi-os');
    if (kpiOs && typeof kpiOs.recordPaidOrder === 'function') {
      kpiOs.recordPaidOrder({
        sku: order.serviceId,
        rail: provider,
        amountUsd: order.subtotal_fiat,
        source: (order.meta && (order.meta.ref || order.meta.utm_source || order.meta.dial)) || null,
        utmCampaign: (order.meta && order.meta.utm_campaign) || null,
        email: order.buyer && order.buyer.email,
      });
    }
  } catch (_) {}
  try {
    const _whBase = process.env.UNICORN_BACKEND_INTERNAL_URL || 'http://127.0.0.1:3000';
    fetch(_whBase + '/internal/webhooks/emit', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        event: 'order.paid',
        payload: {
          orderId: order.orderId,
          serviceId: order.serviceId,
          serviceName: order.serviceName,
          amount_sats: order.amount_sats,
          amount_btc: order.amount_btc,
          currency: order.currency,
          txid: providerRef,
          confirmations: order.confirmations,
          paid_at: order.paid_at,
          entitlement_id: order.entitlement_id,
          paid_via: provider,
        },
      }),
      signal: AbortSignal.timeout(3000),
    }).catch(() => {});
  } catch (_) {}
  return { ok: true, orderId: id, entitlement_id: order.entitlement_id, paid_via: provider, access_token: order.access_token };
}

/**
 * Revoke a paid sovereign order after PayPal refund/chargeback (or admin).
 * Marks refunded and clears usable entitlement binding — idempotent.
 */
function revokeOrderFromProvider(orderId, proof) {
  const id = String(orderId || '').trim();
  const order = ORDERS.get(id);
  if (!order) return { ok: false, error: 'order_not_found' };
  if (order.status === 'refunded' || order.status === 'revoked') {
    return { ok: true, duplicate: true, orderId: id, status: order.status };
  }
  if (order.status !== 'paid' && order.status !== 'pending') {
    return { ok: false, error: 'order_not_revocable', status: order.status };
  }
  const refundGate = require('../commerce/refund-consumption-gate');
  const subject = Object.assign({}, order);
  try {
    const registry = require('./v2/delivery-registry');
    const delivery = registry && typeof registry.get === 'function' ? registry.get(order.orderId) : null;
    if (delivery) subject.delivery = delivery;
  } catch (_) { /* delivery evidence is optional */ }
  const verdict = refundGate.decideRevoke(subject, proof);
  if (verdict.action === 'refuse') {
    return { ok: false, error: verdict.decision.reason, signals: verdict.decision.signals, note: verdict.decision.note };
  }
  const provider = String((proof && proof.provider) || 'alt-rail').toLowerCase().slice(0, 32);
  const providerRef = String((proof && (proof.providerRef || proof.paymentId || proof.paypalOrderId)) || '').slice(0, 128);
  order.status = 'refunded';
  order.refunded_at = new Date().toISOString();
  order.entitlement_revoked = verdict.action === 'revoke_access';
  order.refund = {
    provider,
    providerRef: providerRef || null,
    reason: String((proof && proof.reason) || 'provider_refund').slice(0, 80),
    at: order.refunded_at,
    consumption: verdict.decision.signals,
    access: verdict.action === 'revoke_access' ? 'revoked' : (verdict.decision && verdict.decision.signals && verdict.decision.signals.length ? 'kept_pending_resolution' : 'unused'),
  };
  if (order.amount_sats) AMT_INDEX.delete(order.amount_sats);
  // Referral clawback: refunded orders must not keep referral credit/payout.
  try { require('../../backend/modules/commercial-layer').clawbackReferral(order.orderId); } catch (_) {}
  try { require('../commerce/referral-engine-real').clawbackRedemption(order.orderId); } catch (_) {}
  persistOrder(order);
  console.log('[commerce] REFUNDED via ' + provider, order.orderId, 'ref=' + providerRef);
  try {
    const zac = require('../../backend/modules/zacAlertChannel');
    if (zac && typeof zac.sendTelegram === 'function') {
      Promise.resolve(zac.sendTelegram([
        '↩️ *Order refunded/revoked*',
        `Order \`${order.orderId}\``,
        `Provider: ${provider}`,
        providerRef ? `Ref: ${providerRef}` : null,
        order.serviceId ? `Service: ${order.serviceId}` : null,
      ].filter(Boolean).join('\n'))).catch(() => {});
    }
  } catch (_) { /* optional */ }
  return { ok: true, orderId: id, status: 'refunded', paid_via: order.paid_via || null };
}

// ── Payment watcher (mempool.space) ─────────────────────────────────────────
const WATCH_STATE = { lastScanAt: 0, lastScanOk: false, lastError: null, totalScans: 0, totalMatched: 0 };
async function scanIncoming() {
  WATCH_STATE.totalScans++;
  WATCH_STATE.lastScanAt = Date.now();
  const scanNow = Date.now();
  // Expire before matching so stale invoices cannot be paid by a late tx unless
  // SOVEREIGN_ACCEPT_LATE_PAY=1 explicitly enables the bounded grace window.
  for (const [, o] of ORDERS) {
    // Never expire an invoice whose BTC tx has already been seen in the mempool awaiting confirmation
    if (o.status === 'pending' && !o.tx_seen && scanNow >= o.expires_at_ms) {
      o.status = 'expired';
      AMT_INDEX.delete(o.amount_sats);
      persistOrder(o);
      try {
        const bridge = require('../commerce/canonical-settle-bridge');
        if (bridge && typeof bridge.bridgeExpired === 'function') bridge.bridgeExpired(o);
      } catch (_) {}
    }
  }
  const hasScannableOrder = Array.from(ORDERS.values()).some((o) => {
    if (!o) return false;
    if ((o.status === 'pending' && scanNow < o.expires_at_ms) || pendingReportTx(o)) return true;
    return (o.status === 'expired' || scanNow >= Number(o.expires_at_ms || 0))
      && (scanNow - Number(o.expires_at_ms || 0) <= ORDER_TTL_MS);
  });
  if (!hasScannableOrder) { WATCH_STATE.lastScanOk = true; return { skipped: true }; }

  // Primary mempool.space, then Blockstream / alternate Esplora mirrors.
  const r = await httpJsonExplorer(`/address/${OWNER_BTC}/txs`);
  if (!r.ok) { WATCH_STATE.lastScanOk = false; WATCH_STATE.lastError = r.error || `status=${r.status}`; return { error: WATCH_STATE.lastError }; }
  WATCH_STATE.lastScanOk = true; WATCH_STATE.lastError = null;
  WATCH_STATE.lastExplorer = r.explorer || MEMPOOL_BASE;

  const txs = Array.isArray(r.data) ? r.data : [];
  // Tip height once per scan — required for real confirmation depth
  // (block_height alone is not confirmations).
  let tipHeight = 0;
  try {
    const tip = await httpJsonExplorer('/blocks/tip/height');
    if (tip && tip.ok) tipHeight = Number(tip.data) || 0;
  } catch (_) { tipHeight = 0; }
  let matched = 0;
  let seenDirty = false;
  for (const tx of txs) {
    if (!tx || !tx.txid) continue;
    if (SEEN_TXIDS.has(tx.txid)) continue;
    // Sum outputs to our address
    let outSats = 0;
    for (const vout of (tx.vout || [])) {
      const addr = vout && vout.scriptpubkey_address;
      if (addr === OWNER_BTC) outSats += Number(vout.value || 0);
    }
    if (outSats <= 0) continue;
    const confirmed = !!(tx.status && tx.status.confirmed);
    // Match against exact amount (strictest). Apply tiered confirmation policy:
    // small amounts may settle 0-conf, large amounts require N on-chain confs.
    let orderId = AMT_INDEX.get(outSats);
    let orderForTier = orderId ? ORDERS.get(orderId) : null;
    if (!orderForTier) {
      const exactExpired = findExpiredOrderByExactAmountSats(outSats, scanNow);
      if (exactExpired && (exactExpired.status === 'expired' || scanNow >= Number(exactExpired.expires_at_ms || 0))) {
        orderId = exactExpired.orderId;
        orderForTier = exactExpired;
      }
    }
    if (!orderForTier) {
      const nearest = nearestPendingAmount(outSats);
      recordPaymentException(Object.assign({
        kind: 'payment_amount_mismatch',
        txid: tx.txid,
        outSats,
      }, nearest));
      SEEN_TXIDS.add(tx.txid);
      seenDirty = true;
      continue;
    }
    // Orders store fiat as subtotal_fiat (NOT price_usd/amount_usd).
    const usdForTier = orderForTier && Number(
      orderForTier.subtotal_fiat || orderForTier.price_usd || orderForTier.amount_usd || 0
    );
    const neededConfs = requiredConfsForUsd(usdForTier || 0);
    const blockHeight = confirmed ? Number(tx.status && tx.status.block_height) || 0 : 0;
    let txConfs = 0;
    if (confirmed) {
      if (tipHeight > 0 && blockHeight > 0) txConfs = Math.max(1, tipHeight - blockHeight + 1);
      else txConfs = 1;
    }
    const expiredPayment = orderForTier.status === 'expired' || scanNow >= Number(orderForTier.expires_at_ms || 0);
    const confirmingReport = expiredPayment && pendingReportTx(orderForTier);
    if (confirmingReport && !orderForTier.txids.includes(tx.txid)) continue;
    if (expiredPayment && !confirmingReport && !lateSettleAllowed(orderForTier, scanNow)) {
      if (orderForTier.status === 'pending') {
        orderForTier.status = 'expired';
        AMT_INDEX.delete(orderForTier.amount_sats);
        persistOrder(orderForTier);
      }
      recordPaymentException({
        kind: 'late_payment_expired',
        txid: tx.txid,
        outSats,
        closestOrderId: orderForTier.orderId,
        delta: outSats - Number(orderForTier.amount_sats || 0),
      });
      SEEN_TXIDS.add(tx.txid);
      seenDirty = true;
      continue;
    }
    if (orderId && (neededConfs === 0 ? true : txConfs >= neededConfs)) {
      const order = ORDERS.get(orderId);
      if (order && (order.status === 'pending' || (order.status === 'expired' && lateSettleAllowed(order, scanNow)))) {
        order.status = 'paid';
        order.paid_at = new Date().toISOString();
        order.paid_via = 'btc';
        order.txids = Array.from(new Set([...(order.txids || []), tx.txid]));
        order.confirmations = txConfs;
        order.confs_required = neededConfs;
        order.paid_sats_observed = outSats;
        // BTC txids stay in order.txids only — provider_refs is for PayPal/NOW refs.
        // Grant entitlement
        const entitlement = {
          entitlement_id: 'ent_' + crypto.randomBytes(9).toString('hex'),
          access_token: order.access_token,
          orderId: order.orderId,
          serviceId: order.serviceId,
          serviceName: order.serviceName,
          buyer: order.buyer,
          granted_at: new Date().toISOString(),
          valid_until: order.valid_until || null, // pre-orders carry an expiry; perpetual otherwise
          preorder: !!order.preorder,
          txid: tx.txid,
          amount_sats: outSats,
        };
        entitlement.signature = sign(entitlement);
        order.entitlement_id = entitlement.entitlement_id;
        persistEntitlement(entitlement);
        persistOrder(order);
        AMT_INDEX.delete(outSats);
        SEEN_TXIDS.add(tx.txid);
        seenDirty = true;
        matched++;
        _metricInc('orders_paid');
        console.log('[commerce] PAID', order.orderId, 'service=' + order.serviceId, 'sats=' + outSats, 'txid=' + tx.txid);
        // Stamp invoice attribution + commercial-layer referral code on primary BTC settle path
        try {
          const attribution = require('../commerce/invoice-attribution');
          attribution.stampPaid(order, { provider: 'btc', providerRef: tx.txid });
        } catch (_) {}
        try {
          const buyerEmail = String((order.buyer && order.buyer.email) || '').trim().toLowerCase();
          const issued = require('../../backend/modules/commercial-layer').onConfirmedPayment({
            email: buyerEmail,
            offerId: order.serviceId,
            amountUsd: order.subtotal_fiat,
            amountBtc: order.amount_btc,
            orderId: order.orderId,
            refCode: order.meta && order.meta.commercialRef,
            mock: false,
          });
          if (issued && issued.referralCode) order.referralCode = issued.referralCode;
          persistOrder(order);
        } catch (_) {}
        try {
          const g = order.meta && order.meta.growthExperiment;
          if (g && g.experimentId && g.variantId) {
            require('../../backend/modules/cognitive-growth-optimizer').recordTelemetry({
              experimentId: g.experimentId,
              variantId: g.variantId,
              event: 'paid',
              amountUsd: Number(order.subtotal_fiat || 0),
            });
          }
        } catch (_) {}
        // Affiliate redemption on settle (sovereign path — previously unwired).
        try {
          const affRef = (order.affiliate && order.affiliate.ref) || (order.meta && order.meta.affiliateRef);
          if (affRef) {
            try {
              const acme = require('../../backend/modules/autonomous-client-magnet');
              if (acme && typeof acme.recordReferralHit === 'function') acme.recordReferralHit(affRef, { converted: true });
            } catch (_) {}
            const refEng = require('../commerce/referral-engine-real');
            const buyerEmail = String((order.buyer && order.buyer.email) || '').trim().toLowerCase();
            const red = refEng.recordRedemption({
              code: affRef,
              referredEmail: buyerEmail,
              orderId: order.orderId,
              amountUsd: Number(order.subtotal_fiat || 0),
            });
            order.affiliate = Object.assign({}, order.affiliate || {}, {
              ref: affRef,
              redemption: { ok: !!(red && red.ok), payoutUsd: red && red.payoutUsd, duplicate: !!(red && red.duplicate) },
            });
            persistOrder(order);
          }
        } catch (affErr) {
          console.warn('[commerce] affiliate redeem skipped:', affErr && affErr.message);
        }
        if (!order.preorder) creditPaidModule(order);
        // Canonical Settle Bridge — mirror paid onto portal shadow order.
        try {
          const bridge = require('../commerce/canonical-settle-bridge');
          const bp = bridge.bridgePaid(order);
          if (bp && !bp.ok && bp.reason !== 'no_portal_order') {
            console.warn('[commerce] settle bridge paid:', bp.reason || bp.error);
          }
        } catch (bridgeErr) {
          console.warn('[commerce] settle bridge paid skipped:', bridgeErr && bridgeErr.message);
        }
        try {
          const ppcos = require('../commerce/post-pay-closure-os');
          if (ppcos && typeof ppcos.onOrderPaid === 'function') {
            order.post_pay_closure = ppcos.onOrderPaid(order);
            persistOrder(order);
          }
        } catch (e) {
          console.warn('[commerce] post-pay closure skipped:', e && e.message);
        }
        // ─── Delivery hook: forward-only, fire-and-forget via registered hook ─
        if (!order.preorder) _fireDelivery(order);
        _fireFunnel('checkout_paid', { serviceId: order.serviceId, value: order.subtotal_fiat });
        // ─── C1: emit `order.paid` webhook (forward-only, fire-and-forget) ───
        // Backend webhook-emitter is reached via internal HTTP (loopback).
        // Failure is silent — order state is already persisted; subscribers
        // that miss the webhook can still poll /api/order/:id/status.
        try {
          const _whBase = process.env.UNICORN_BACKEND_INTERNAL_URL || 'http://127.0.0.1:3000';
          fetch(_whBase + '/internal/webhooks/emit', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              event: 'order.paid',
              payload: {
                orderId: order.orderId,
                serviceId: order.serviceId,
                serviceName: order.serviceName,
                amount_sats: outSats,
                amount_btc: order.amount_btc,
                currency: order.currency,
                txid: tx.txid,
                confirmations: txConfs,
                paid_at: order.paid_at,
                entitlement_id: order.entitlement_id,
              },
            }),
            signal: AbortSignal.timeout(3000),
          }).catch(() => {});
        } catch (_) {}
      }
    } else if (orderId && orderForTier && orderForTier.status === 'pending') {
      orderForTier.txids = Array.from(new Set([...(orderForTier.txids || []), tx.txid]));
      orderForTier.confirmations = Math.max(Number(orderForTier.confirmations || 0), txConfs);
      orderForTier.confs_required = neededConfs;
      orderForTier.paid_sats_observed = outSats;
      orderForTier.tx_seen = true;
      persistOrder(orderForTier);
      continue;
    }
    // Mark tx seen even if not matched (avoid re-scan cost next cycle)
    SEEN_TXIDS.add(tx.txid);
    seenDirty = true;
  }
  if (matched > 0) WATCH_STATE.totalMatched += matched;
  if (seenDirty || matched > 0) persistState();
  return { matched, scanned: txs.length };
}

// ── QR SVG (BIP-21, first-party endpoint) ───────────────────────────────────
async function qrSvg(data) {
  try {
    const QR = require('qrcode');
    return await QR.toString(String(data || ''), {
      type: 'svg',
      errorCorrectionLevel: 'M',
      margin: 1,
      width: 360,
    });
  } catch (_) {
    const txt = escapeHtml(String(data || ''));
    return `<svg xmlns="http://www.w3.org/2000/svg" width="360" height="360" viewBox="0 0 360 360"><rect width="360" height="360" fill="#fff"/><text x="20" y="180" font-family="monospace" font-size="12" fill="#000">${txt}</text></svg>`;
  }
}

// ── Checkout HTML page ──────────────────────────────────────────────────────
// Renders the human-facing /checkout/:orderId page. Historic bug: the template
// referenced `${TOK}` as a JS expression (undefined) which threw at render
// time AFTER `res.writeHead(200)` had already been sent — leaving nginx to
// serve the "restoring service" maintenance page. Fixed by using the escaped
// order.access_token directly for server-rendered hrefs, and by using
// `${'${TOK}'}` (a literal `${TOK}` in the emitted JS) as a placeholder that
// only the client-side <script> reads. All numeric formatters are wrapped in
// Number(...||0).toFixed(...) so missing fields cannot throw.
function checkoutHtml(order, opts) {
  const o = order || {};
  const nonce = opts && opts.nonce ? String(opts.nonce) : '';
  const nonceAttr = nonce ? ` nonce="${escapeHtml(nonce)}"` : '';
  const currency = escapeHtml(o.currency || 'USD');
  const subtotal = Number(o.subtotal_fiat || 0).toFixed(2);
  const price = `${subtotal} ${currency}`;
  const btc = Number(o.amount_btc || 0).toFixed(8);
  const sats = Number(o.amount_sats || 0);
  const btcPriceAtQuote = Number(o.btc_price_at_quote || 0);
  const expiresAtMs = Number(o.expires_at_ms || 0);
  const expiresIn = Math.max(0, Math.floor((expiresAtMs - Date.now()) / 1000));
  const orderId = escapeHtml(o.orderId || '');
  const orderIdJs = jsStringEscape(o.orderId || '');
  const serviceName = escapeHtml(o.serviceName || o.serviceId || 'Service');
  const serviceNameJs = jsStringEscape(o.serviceName || o.serviceId || 'Service');
  const serviceIdJs = jsStringEscape(o.serviceId || '');
  const subtotalJs = jsStringEscape(subtotal);
  const qty = Number(o.qty || 1);
  const receiveAddress = escapeHtml(o.receive_address || '');
  const bip21 = escapeHtml(o.bip21 || '');
  const bip21Js = jsStringEscape(o.bip21 || '');
  const receiveAddressJs = jsStringEscape(o.receive_address || '');
  const btcJs = jsStringEscape(btc);
  const priceSource = escapeHtml(o.price_source || '');
  // Access token: use the actual escaped token for server-rendered hrefs, and
  // pass it into the client-side script via a safely JS-escaped literal.
  const accessToken = escapeHtml(o.access_token || '');
  const accessTokenJs = jsStringEscape(o.access_token || '');
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Checkout · ${serviceName} · ZeusAI</title>
<meta name="robots" content="noindex">
<style>
:root{color-scheme:dark;--bg:#05040a;--fg:#eaf0ff;--mut:#9aa3b2;--acc:#7cf3ff;--ok:#28f088;--warn:#ffb86b;--line:#1a1a2e}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--fg);font:15px/1.5 ui-sans-serif,system-ui,Segoe UI,Inter,sans-serif}
.wrap{max-width:720px;margin:0 auto;padding:32px 20px}
h1{font-size:22px;margin:0 0 4px}.sub{color:var(--mut);margin:0 0 24px}
.card{background:#0b0a15;border:1px solid var(--line);border-radius:14px;padding:22px;margin:16px 0}
.row{display:flex;justify-content:space-between;gap:12px;padding:8px 0;border-bottom:1px dashed var(--line)}
.row:last-child{border-bottom:0}.k{color:var(--mut)}.v{font-weight:600}
.mono{font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-size:13px;word-break:break-all}
.copy{background:#14132a;border:1px solid var(--line);color:var(--fg);padding:6px 10px;border-radius:8px;cursor:pointer;font-size:12px;margin-left:6px}
.qr{display:flex;justify-content:center;padding:14px;background:#fff;border-radius:12px}
.qr img{width:260px;height:260px;display:block}
.cta{display:inline-block;background:var(--acc);color:#05040a;font-weight:700;padding:10px 16px;border-radius:10px;text-decoration:none;margin-right:8px}
.status{display:inline-block;padding:6px 12px;border-radius:999px;font-weight:700;font-size:13px}
.status.pending{background:#2a210b;color:var(--warn)}.status.paid{background:#0f2a1b;color:var(--ok)}.status.expired{background:#2a0f0f;color:#ff6b6b}
.note{color:var(--mut);font-size:13px;margin-top:8px}
.grant{background:#0f2a1b;border:1px solid #165232;border-radius:12px;padding:16px;margin-top:16px;display:none}
.grant.on{display:block}
footer{color:var(--mut);font-size:12px;margin-top:32px;text-align:center}
a{color:var(--acc)}
</style></head><body><div class="wrap">
<h1>Checkout</h1><p class="sub">${serviceName} · Order <span class="mono">${orderId}</span></p>

<div class="card">
  <div class="row"><span class="k">Service</span><span class="v">${serviceName}</span></div>
  <div class="row"><span class="k">Quantity</span><span class="v">${qty}</span></div>
  <div class="row"><span class="k">Subtotal</span><span class="v">${price}</span></div>
  <div class="row"><span class="k">Pay exactly</span><span class="v mono">${btc} BTC <small class="k">(${sats.toLocaleString()} sats)</small></span></div>
  <div class="row"><span class="k">BTC price at quote</span><span class="v">${btcPriceAtQuote.toLocaleString()} ${currency} <small class="k">(${priceSource})</small></span></div>
  <div class="row"><span class="k">Status</span><span class="v"><span id="st" class="status pending">pending</span></span></div>
  <div class="row"><span class="k">Expires in</span><span class="v" id="cd">${expiresIn}s</span></div>
  <div class="row"><span class="k">Delivery email</span><span class="v" id="buyerEmailLabel">${escapeHtml((o.buyer && o.buyer.email) || 'optional — add below')}</span></div>
</div>

<div class="card" id="armedRailsContinuum" aria-label="Armed Rails Continuum" data-ark="1.0" style="padding:14px 16px">
  <p style="margin:0 0 8px"><b>Verified Payment &amp; Instant Delivery Rails</b></p>
  <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:8px;font-size:12.5px">
    <div><span class="k">Bitcoin Direct</span><div class="v" id="arkBtc">Live · -10% Discount</div></div>
    <div><span class="k">Debit / Credit Card</span><div class="v" id="arkCard">Live · Visa / Mastercard</div></div>
    <div><span class="k">PayPal</span><div class="v" id="arkPaypal">Live · Instant Approval</div></div>
    <div><span class="k">NOWPayments</span><div class="v" id="arkNow">Live · 300+ Crypto</div></div>
    <div><span class="k">Delivery</span><div class="v" id="arkEmail">Instant on this page</div></div>
  </div>
  <p class="note" id="arkNote" style="margin:8px 0 0">Your signed deliverable and Ed25519 receipt unlock automatically on this page as soon as payment clears.</p>
</div>
<script${nonceAttr}>
(function(){
  try{if(window.trustedTypes&&window.trustedTypes.createPolicy&&!window.trustedTypes.defaultPolicy){window.trustedTypes.createPolicy('default',{createHTML:function(s){return String(s);},createScriptURL:function(s){return String(s);},createScript:function(s){return String(s);}});}}catch(_){}
  function set(id,t){var el=document.getElementById(id);if(el)el.textContent=t;}
  fetch('/api/payment/methods',{cache:'no-store'}).then(function(r){return r.json()}).then(function(j){
    var methods=(j&&j.methods)||[];
    var card=methods.some(function(m){var id=String((m&&m.id)||'').toLowerCase();return (id==='card'||id==='stripe')&&m.active!==false&&m.settleReady!==false;});
    var paypal=methods.some(function(m){return String((m&&m.id)||'').toLowerCase()==='paypal'&&m.active!==false&&m.settleReady!==false;});
    var nowp=methods.some(function(m){return String((m&&m.id)||'').toLowerCase()==='nowpayments'&&m.active!==false&&m.settleReady!==false;});
    var email=!!(j&&j.emailConfigured);
    set('arkCard', card ? 'Live · Visa / Mastercard / Apple Pay' : (paypal ? 'Live · Visa / Mastercard Guest Card' : (nowp ? 'Live · Hosted Invoice' : 'Use Bitcoin (-10%)')));
    set('arkPaypal', paypal ? 'Live · PayPal Checkout' : 'Use Bitcoin (-10%) or Crypto');
    set('arkNow', nowp ? 'Live · 300+ Cryptocurrencies' : 'Use Bitcoin (-10%)');
    set('arkEmail', email ? 'Instant download + email receipt' : 'Instant download on this page');
    set('arkNote', 'Your signed deliverable and Ed25519 receipt unlock automatically on this page as soon as payment clears.');
  }).catch(function(){});
})();
</script>

${!String((o.buyer && o.buyer.email) || '').trim() ? `
<div class="card" id="emailCaptureCard">
  <p style="margin:0 0 10px"><b>Delivery email</b> <span class="k">(optional — for receipt + deliverable)</span></p>
  <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center">
    <input id="deliveryEmail" type="email" autocomplete="email" placeholder="you@company.com" style="flex:1;min-width:200px;background:#14132a;border:1px solid var(--line);color:var(--fg);padding:10px 12px;border-radius:8px;font-size:14px"/>
    <button type="button" class="cta" id="saveEmailBtn" style="background:#14132a;color:#eaf0ff;border:1px solid var(--line)">Save email</button>
  </div>
  <p class="note" id="emailSaveMsg" style="margin-top:8px">You can pay first — email can be added any time before delivery.</p>
</div>` : ''}

<div class="card" id="btcPayCard">
  <div class="qr"><img id="btcQrImg" alt="BIP-21 QR" src="/checkout/${orderId}/qr.svg" loading="eager"
    onerror="this.onerror=null;this.src='/api/qr?d='+encodeURIComponent('${bip21Js}');"></div>
  <canvas id="btcQrCanvas" width="280" height="280" style="display:none;margin:0 auto"></canvas>
  <script${nonceAttr}>
  (function(){
    // Durable QR: if both img endpoints fail, draw via /api/qr fetch → blob, else show BIP-21 text.
    var img = document.getElementById('btcQrImg');
    var canvas = document.getElementById('btcQrCanvas');
    var uri = '${bip21Js}';
    function showCanvasFromBlob(blob){
      if (!canvas || !blob) return;
      var url = URL.createObjectURL(blob);
      var i = new Image();
      i.onload = function(){
        try {
          canvas.style.display = 'block';
          if (img) img.style.display = 'none';
          var ctx = canvas.getContext('2d');
          ctx.clearRect(0,0,canvas.width,canvas.height);
          ctx.drawImage(i, 0, 0, canvas.width, canvas.height);
        } catch(_){}
        try { URL.revokeObjectURL(url); } catch(_){}
      };
      i.src = url;
    }
    setTimeout(function(){
      if (!img) return;
      // If the img never became a real image (backend HTML leak), force /api/qr.
      if (!img.naturalWidth || img.naturalWidth < 8) {
        fetch('/api/qr?d=' + encodeURIComponent(uri), { cache: 'no-store' })
          .then(function(r){ return r.ok ? r.blob() : null; })
          .then(function(b){ if (b && String(b.type||'').indexOf('image') === 0) showCanvasFromBlob(b); })
          .catch(function(){});
      }
    }, 1200);
  })();
  </script>
  <p class="note" style="text-align:center;margin-top:16px">Scan with any Bitcoin wallet (on-chain). The exact amount is critical — it is the payment identifier.</p>
  <div class="row"><span class="k">Address</span><span class="v mono">${receiveAddress} <button class="copy" data-copy="${receiveAddress}">copy</button></span></div>
  <div class="row"><span class="k">Amount</span><span class="v mono">${btc} BTC <button class="copy" data-copy="${escapeHtml(btc)}">copy</button></span></div>
  <div class="row"><span class="k">Exact sats</span><span class="v mono">${sats.toLocaleString()} <button class="copy" data-copy="${escapeHtml(String(sats))}">copy</button></span></div>
  <div class="row"><span class="k">BIP-21 URI</span><span class="v mono">${bip21} <button class="copy" data-copy="${bip21}">copy</button></span></div>
  <div class="row"><span class="k">Share invoice</span><span class="v mono" id="shareInvoiceUrl">/checkout/${orderId} <button class="copy" data-copy="${escapeHtml(OWNER_DOMAIN)}/checkout/${orderId}">copy link</button></span></div>
  <div style="margin-top:16px;display:flex;gap:10px;flex-wrap:wrap;align-items:center">
    <a class="cta" id="openInWalletBtn" href="${bip21}" rel="noopener" style="background:#f7931a;color:#05040a;font-weight:700">⚡ Open in wallet</a>
    <button type="button" class="cta" id="copyDetailsBtn" style="background:#14132a;color:#eaf0ff;border:1px solid var(--line);cursor:pointer">📋 Copy address &amp; sats</button>
    <button type="button" class="cta" id="saveOfflinePassBtn" style="background:#10221c;color:#6ee7b7;border:1px solid #1e5b44;cursor:pointer">💾 Save Offline Recovery Pass</button>
    <button type="button" class="cta" id="notifyPaidBtn" style="background:#141a33;color:#93c5fd;border:1px solid #24365e;cursor:pointer">🔔 Alert Me When Paid</button>
    <a class="cta" style="background:#14132a;color:#eaf0ff;border:1px solid var(--line)" href="${escapeHtml(OWNER_DOMAIN)}" target="_blank" rel="noopener">Back to site</a>
  </div>
  <div id="walletFeedback" style="display:none;margin-top:14px;padding:14px 16px;border-radius:12px;background:rgba(247,147,26,.12);border:1px solid rgba(247,147,26,.35);font-size:13.5px;line-height:1.6">
    <div style="font-weight:700;color:#ffd36a;margin-bottom:6px" id="walletFeedbackTitle">⚡ Wallet triggered &amp; payment details copied!</div>
    <div id="walletFeedbackBody" style="color:#eaf0ff">
      If your wallet application did not open automatically, your address and exact sats have been copied to clipboard. You can paste them into your wallet (Exodus, BlueWallet, Muun, Binance, Kraken, Trust Wallet, etc.) or scan the QR code above.
    </div>
  </div>
  <p class="note">Air-gapped wallets: copy exact sats + address, or scan the QR. The unique sat amount is the payment identifier — no account required.</p>
  <p class="note">Email is optional. When this page says paid, reload it — your autonomous Unicorn service activates automatically on this page with no inbox required.</p>
</div>

<div class="card" id="paypalFailBanner" style="display:none;border-color:#5c4316;background:#2a210b">
  <p style="margin:0 0 8px;color:#ffdf9d"><b id="paypalFailTitle">PayPal did not complete</b></p>
  <p class="note" id="paypalFailBody" style="color:#ffdf9d;margin:0 0 12px">Your order is still pending — nothing was charged. Continue with Bitcoin or card/crypto below, or retry PayPal with a buyer account (not the ZeusAI merchant login).</p>
  <p style="margin:0;display:flex;gap:8px;flex-wrap:wrap">
    <a class="cta" href="#btcPayCard" id="paypalFailBtc" style="background:#f7931a;color:#05040a">Pay with Bitcoin →</a>
    <button type="button" class="cta" id="paypalFailNow" style="background:#14132a;color:#eaf0ff;border:1px solid var(--line)">Pay with card / crypto →</button>
    <button type="button" class="cta" id="paypalFailRetry" style="background:#0070ba;color:#fff">Retry PayPal (buyer account)</button>
  </p>
</div>

<div class="card" id="altRailsCard">
  <p style="margin:0 0 10px"><b>Pay another way</b> <span class="k">(same order · Bitcoin stays available)</span></p>
  <p class="note" id="doublePayWarn" style="display:none;color:var(--warn);margin:0 0 10px">You started an alternate rail — do not also send BTC unless that rail fails.</p>
  <p class="note" id="paypalBuyerHint" style="display:none;margin:0 0 10px">Tip: complete payment with a buyer account or guest Debit/Credit Card checkout.</p>
  <p style="margin:0 0 12px;display:flex;gap:8px;flex-wrap:wrap">
    <button type="button" class="cta" id="payPaypalBtn" style="background:#0070ba;color:#fff">Pay with PayPal</button>
    <button type="button" class="cta" id="payCardBtn" style="background:#1f8f4e;color:#fff">Pay with card</button>
    <button type="button" class="cta" id="payNowBtn" style="background:#14132a;color:#eaf0ff;border:1px solid var(--line)">Pay with NOWPayments</button>
    <button type="button" class="cta" id="payPackBtn" style="background:#14132a;color:#eaf0ff;border:1px solid var(--line)">Build pay pack →</button>
  </p>
  <p class="note" id="altRailsMsg">Bitcoin, PayPal, card, and NOWPayments stay on this order. Pick one rail.</p>
  <div id="payPackLinks" class="note" style="margin-top:8px"></div>
</div>

  <div class="grant" id="confirmWait" style="background:#2a210b;border-color:#5c4316;color:#ffdf9d">
  <h2 style="margin:0 0 6px">⏳ Payment seen — awaiting confirmations</h2>
  <p style="margin:0" id="confirmWaitText">Waiting for the required confirmation depth before activation.</p>
  </div>

  <div class="grant" id="btcExceptionBanner" style="background:#2e1620;border-color:#8a2c48;color:#ffd0de">
  <h2 style="margin:0 0 6px">⚠️ Bitcoin amount mismatch detected</h2>
  <p style="margin:0" id="btcExceptionText">An incoming transaction differed from the exact invoice sat amount (often caused by exchange withdrawal fees). Contact support with your Order ID &amp; txid or send a matching top-up.</p>
  </div>

  <div class="grant${o.status === 'paid' ? ' on' : ''}" id="grant">
  <h2 style="margin:0 0 6px">✅ Payment received — autonomous Unicorn service activated</h2>
  <p style="margin:0 0 12px">Your dedicated Unicorn modules, live workspace, and cryptographic access token are now active automatically.</p>
  <div class="row"><span class="k">Access token</span><span class="v mono" id="tok"></span></div>
  <div class="row"><span class="k">Entitlement</span><span class="v mono" id="ent">—</span></div>
  <div class="row"><span class="k">Txid</span><span class="v mono" id="tx">—</span></div>
  <div class="row"><span class="k">Fulfillment</span><span class="v" id="packStatus">processing</span></div>
  <div id="aspeLiveBox" style="margin:12px 0;padding:14px;border-radius:12px;background:rgba(138,92,255,.12);border:1px solid rgba(138,92,255,.42)">
    <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:8px">
      <strong style="color:#00ffa3">⚡ Autonomous Unicorn Service Runtime (ASPE/1.0)</strong>
      <button type="button" class="cta" id="aspeRunBtn" style="background:linear-gradient(135deg,#8a5cff,#3ea0ff);color:#fff;padding:6px 12px;font-size:12px">⚡ Run Live Autonomous Cycle</button>
    </div>
    <div id="aspeStatusLine" class="note" style="margin:0;color:#dbe7ff">Activating dedicated Unicorn modules &amp; workspace…</div>
    <pre id="aspeLiveOut" hidden style="margin:8px 0 0;white-space:pre-wrap;font-family:ui-monospace,monospace;font-size:12px;line-height:1.45;max-height:220px;overflow:auto;background:#070a12;border:1px solid #243044;border-radius:8px;padding:10px;color:#00ffa3"></pre>
  </div>
  <pre id="packBody" hidden style="margin:12px 0 0;white-space:pre-wrap;font-family:ui-monospace,monospace;font-size:12.5px;line-height:1.5;max-height:480px;overflow:auto;background:#0b0f17;border:1px solid #243044;border-radius:10px;padding:12px;color:#eaf0ff"></pre>
  <p class="note">A W3C Verifiable Credential receipt and Ed25519 autonomous activation proof have been issued.</p>
  <p style="margin-top:10px"><a class="cta" id="walletDl" download="zeusai-entitlement.json" href="/api/entitlements/${accessToken}/wallet.json" style="background:#f7931a;color:#05040a">💼 Add to wallet (VC)</a>
  <button type="button" class="cta" style="background:#14132a;color:#eaf0ff;border:1px solid var(--line)" id="verifyLink" data-live-inspect="/api/entitlements/${accessToken}" data-live-title="Verify entitlement">🔎 Verify entitlement</button>
  <button type="button" class="cta" style="background:#14132a;color:#eaf0ff;border:1px solid var(--line)" id="deliveryLink" data-live-inspect="/api/delivery/${orderId}?access_token=${accessToken}" data-live-title="Delivery package">📦 View delivery package</button>
  <a class="cta" id="deliveryFile" href="/api/delivery/${orderId}?format=artifact&amp;access_token=${accessToken}" download style="background:#3ddc84;color:#04140c">Download Complete Deliverable</a>
  <a class="cta" id="b2bInvoiceLink" href="/invoice/${orderId}?access_token=${accessToken}" target="_blank" rel="noopener noreferrer" style="background:#14132a;color:#eaf0ff;border:1px solid var(--line)">🧾 B2B Tax Invoice (PDF)</a></p>
  <p class="note" id="referralLine" style="margin-top:8px">A referral link appears here after payment is confirmed.</p>
  <p class="note" style="margin-top:8px">Your live autonomous service and signed package are immediately unlocked here. No email is required.</p>
  <div id="postPayCompoundingCard" style="display:none;margin-top:14px;padding:14px;border-radius:12px;background:rgba(0,255,163,.06);border:1px solid rgba(0,255,163,.3)">
    <p style="margin:0 0 6px"><b style="color:#00ffa3">🚀 Compound Your Results — Recommended Autonomous Upgrades</b></p>
    <p class="note" style="margin:0 0 10px">Pair your newly activated Unicorn service with the next autonomous layer (BTC saves an extra 10%).</p>
    <div id="postPayCompoundingList" style="display:flex;gap:8px;flex-wrap:wrap"></div>
  </div>
  <div style="margin-top:14px;padding-top:12px;border-top:1px dashed #165232">
    <p style="margin:0 0 6px"><b>🎁 Gift this service</b></p>
    <p class="note" style="margin:0 0 8px">Mint a signed redemption code — recipient gets ZeusAI on you. Public endpoint, no login.</p>
    <div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center">
      <input id="giftFrom" type="email" placeholder="Your email" style="flex:1;min-width:160px;background:#14132a;border:1px solid var(--line);color:var(--fg);padding:8px 10px;border-radius:8px;font-size:13px"/>
      <input id="giftTo" type="email" placeholder="Recipient email (optional)" style="flex:1;min-width:180px;background:#14132a;border:1px solid var(--line);color:var(--fg);padding:8px 10px;border-radius:8px;font-size:13px"/>
      <button type="button" class="cta" id="giftBtn" style="background:#8a5cff;color:#fff">Mint gift code →</button>
    </div>
    <div id="giftOut" class="note" style="margin-top:8px"></div>
  </div>
</div>

<footer>Settlement: direct on-chain to owner wallet · No custodian · 30Y-LTS sovereign commerce · ${escapeHtml(OWNER_DOMAIN)}</footer>
</div>
${require('./live-inspect-bootstrap').scriptTag().replace('<script>', `<script${nonceAttr}>`)}
<script${nonceAttr}>
(function(){
  var TOK='${accessTokenJs}';
  var ORDER_ID='${orderIdJs}';
  var SVC_ID='${serviceIdJs}';
  var SVC_NAME='${serviceNameJs}';
  var SUBTOTAL_USD='${subtotalJs}';
  var expSec=${expiresIn};
  var URI='${bip21Js}';
  var ADDR='${receiveAddressJs}';
  var SATS='${escapeHtml(String(sats))}';
  var BTC_AMT='${btcJs}';
  var __sscrNotifiedPaid=false;
  try {
    localStorage.setItem('zeus_sscr_order_v1', JSON.stringify({
      orderId: ORDER_ID,
      serviceId: SVC_ID,
      serviceName: SVC_NAME,
      subtotalUsd: Number(SUBTOTAL_USD || 0),
      checkoutUrl: '/checkout/' + encodeURIComponent(ORDER_ID),
      savedAt: Date.now()
    }));
  } catch(_) {}

  var savePassBtn = document.getElementById('saveOfflinePassBtn');
  if (savePassBtn) {
    savePassBtn.addEventListener('click', function() {
      var origin = (window.location && window.location.origin) || 'https://zeusai.pro';
      var resumeUrl = origin + '/checkout/' + encodeURIComponent(ORDER_ID);
      var deliveryUrl = origin + '/api/delivery/' + encodeURIComponent(ORDER_ID) + '?format=artifact&access_token=' + encodeURIComponent(TOK);
      var passHtml = '<!doctype html><html lang="en"><head><meta charset="utf-8"><title>ZeusAI Sovereign Recovery Pass - ' + ORDER_ID + '</title>'
        + '<style>body{font-family:system-ui,sans-serif;background:#060912;color:#eaf0ff;padding:32px;max-width:680px;margin:0 auto;line-height:1.6}a{color:#00ffa3}code{background:#0e172c;padding:2px 6px;border-radius:6px;word-break:break-all}.card{background:#0d1323;border:1px solid #1d2a44;border-radius:14px;padding:22px}</style></head><body>'
        + '<div class="card"><h1>ZeusAI Sovereign Order Recovery Pass</h1>'
        + '<p><b>Service:</b> ' + SVC_NAME + '<br><b>Order ID:</b> <code>' + ORDER_ID + '</code><br><b>Amount:</b> $' + SUBTOTAL_USD + ' USD (' + BTC_AMT + ' BTC / ' + SATS + ' sats)<br><b>BTC Address:</b> <code>' + ADDR + '</code><br><b>Access Token:</b> <code>' + TOK + '</code></p>'
        + '<p><a href="' + resumeUrl + '">Open Live Checkout &amp; Delivery Page</a> | <a href="' + deliveryUrl + '">Direct Artifact Download (after payment)</a></p>'
        + '<p style="font-size:12px;color:#8fa5cc">Zero-SMTP Sovereign Recovery Pass (SSCR/1.0). Keep this file private — it holds your order access token.</p></div></body></html>';
      try {
        var blob = new Blob([passHtml], { type: 'text/html;charset=utf-8' });
        var dlUrl = URL.createObjectURL(blob);
        var a = document.createElement('a');
        a.href = dlUrl;
        a.download = 'zeusai-recovery-' + ORDER_ID + '.html';
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        setTimeout(function(){ try { URL.revokeObjectURL(dlUrl); } catch(_){} }, 2000);
        savePassBtn.textContent = '✓ Recovery Pass Saved';
      } catch(_) {}
    });
  }

  var notifyBtn = document.getElementById('notifyPaidBtn');
  if (notifyBtn) {
    if (typeof Notification === 'undefined') {
      notifyBtn.style.display = 'none';
    } else if (Notification.permission === 'granted') {
      notifyBtn.textContent = '🔔 Paid Alert Armed ✓';
    }
    notifyBtn.addEventListener('click', function() {
      if (typeof Notification === 'undefined') return;
      Notification.requestPermission().then(function(perm) {
        notifyBtn.textContent = perm === 'granted' ? '🔔 Paid Alert Armed ✓' : '🔕 Notifications Blocked';
      }).catch(function(){});
    });
  }

  function copy(s, btn){
    try{
      if(navigator.clipboard && navigator.clipboard.writeText){
        navigator.clipboard.writeText(s);
      } else {
        var ta = document.createElement('textarea');
        ta.value = s; ta.style.position = 'fixed'; ta.style.opacity = '0';
        document.body.appendChild(ta); ta.select(); document.execCommand('copy');
        document.body.removeChild(ta);
      }
      if(btn){
        var prevText = btn.textContent;
        var prevBg = btn.style.background;
        var prevColor = btn.style.color;
        btn.textContent = 'Copied! ✓';
        btn.style.background = '#28f088';
        btn.style.color = '#05040a';
        setTimeout(function(){
          btn.textContent = prevText;
          btn.style.background = prevBg;
          btn.style.color = prevColor;
        }, 2000);
      }
    }catch(e){}
  }
  document.addEventListener('click',function(ev){
    var b=ev.target&&ev.target.closest&&ev.target.closest('button.copy[data-copy]');
    if(b){copy(b.getAttribute('data-copy'), b);}
  });

  var openWalletBtn = document.getElementById('openInWalletBtn');
  var walletFeedback = document.getElementById('walletFeedback');
  if (openWalletBtn) {
    openWalletBtn.addEventListener('click', function(ev) {
      ev.preventDefault();
      copy(URI);
      if (walletFeedback) {
        walletFeedback.style.display = 'block';
        var tEl = document.getElementById('walletFeedbackTitle');
        var bEl = document.getElementById('walletFeedbackBody');
        if (tEl) tEl.textContent = '⚡ Wallet triggered & details copied!';
        if (bEl) bEl.innerHTML = 'Payment URI copied to clipboard. If your wallet application (Electrum, BlueWallet, Exodus, Muun, etc.) did not pop up automatically, paste the address below or scan the QR code.<br><div style="margin-top:6px;font-family:ui-monospace,monospace;font-size:12px;color:#8ad3ff">Address: ' + ADDR + '<br>Exact amount: ' + BTC_AMT + ' BTC (' + Number(SATS).toLocaleString() + ' sats)</div>';
        try { walletFeedback.scrollIntoView({ behavior: 'smooth', block: 'nearest' }); } catch(_) {}
      }
      if (window.webln && typeof window.webln.enable === 'function') {
        window.webln.enable().catch(function() {});
      }
      try {
        var ifr = document.createElement('iframe');
        ifr.style.display = 'none';
        ifr.src = URI;
        document.body.appendChild(ifr);
        setTimeout(function(){ try { document.body.removeChild(ifr); } catch(_){} }, 2000);
      } catch(_) {}
      setTimeout(function() {
        try { window.location.href = URI; } catch(_) {}
      }, 50);
    });
  }

  var copyDetailsBtn = document.getElementById('copyDetailsBtn');
  if (copyDetailsBtn) {
    copyDetailsBtn.addEventListener('click', function() {
      var fullDetails = 'Address: ' + ADDR + '\\nAmount: ' + BTC_AMT + ' BTC (' + SATS + ' sats)\\nURI: ' + URI;
      copy(fullDetails, copyDetailsBtn);
      if (walletFeedback) {
        walletFeedback.style.display = 'block';
        var tEl = document.getElementById('walletFeedbackTitle');
        var bEl = document.getElementById('walletFeedbackBody');
        if (tEl) tEl.textContent = '📋 Payment details copied to clipboard!';
        if (bEl) bEl.innerHTML = 'Paste the address <b>' + ADDR + '</b> and amount <b>' + BTC_AMT + ' BTC</b> (' + Number(SATS).toLocaleString() + ' sats) directly into your Bitcoin wallet.';
        try { walletFeedback.scrollIntoView({ behavior: 'smooth', block: 'nearest' }); } catch(_) {}
      }
    });
  }
  setInterval(function(){if(expSec>0){expSec--;var cd=document.getElementById('cd');if(cd)cd.textContent=expSec+'s';}},1000);
  function poll(){
    fetch('/api/order/'+encodeURIComponent(ORDER_ID)+'/status',{cache:'no-store'}).then(function(r){return r.json();}).then(function(j){
      var s=document.getElementById('st');
      if(s){s.className='status '+(j.status||'pending');s.textContent=j.status||'pending';}
      var wait=document.getElementById('confirmWait');
      var confs=Number((j&&j.confirmations)||0), req=Number((j&&j.confs_required)||0);
      var hasTx=!!(j&&j.txids&&j.txids.length);
      if(wait){
        var waiting=(j.status==='pending' && (confs>0 || (req>0 && hasTx)));
        wait.classList.toggle('on', waiting);
        var wt=document.getElementById('confirmWaitText');
        if(wt&&waiting) wt.textContent='Transaction seen: '+confs+'/'+req+' confirmations. Delivery unlocks automatically when confirmed.';
      }
      if(j.rails&&j.rails.nowpayments&&j.rails.nowpayments.partialPaid){
        setAltMsg(j.rails.nowpayments.honesty||'Partial card/crypto payment seen — waiting for full amount.');
        if(s){s.textContent='partial'; s.className='status pending';}
      }
      if(j.payment_exception){
        var excBox=document.getElementById('btcExceptionBanner');
        var excTxt=document.getElementById('btcExceptionText');
        if(excBox) excBox.classList.add('on');
        if(excTxt) excTxt.textContent='Detected incoming BTC exception ('+(j.payment_exception.reason||'amount_mismatch')+')'+(j.payment_exception.observed_sats?(' · observed '+Number(j.payment_exception.observed_sats).toLocaleString()+' sats vs expected '+Number(j.payment_exception.expected_sats||SATS).toLocaleString()+' sats'):'')+'. Your funds are safe — contact '+String('${escapeHtml(process.env.OWNER_EMAIL || 'vladoi_ionut@yahoo.com')}')+' with Order '+ORDER_ID+' for instant reconciliation.';
      }
      if(j.doublePayWarning){ showDoublePay(); }
      if(j.status==='paid'){
        if(!__sscrNotifiedPaid){
          __sscrNotifiedPaid=true;
          try {
            if (typeof Notification !== 'undefined' && Notification.permission === 'granted') {
              new Notification('ZeusAI Payment Confirmed', { body: SVC_NAME + ' is now unlocked on your checkout page.' });
            }
          } catch(_) {}
        }
        var g=document.getElementById('grant');if(g)g.classList.add('on');
        var tk=document.getElementById('tok');if(tk)tk.textContent=TOK;
        var en=document.getElementById('ent');if(en)en.textContent=j.entitlement_id||'—';
        var tx=document.getElementById('tx');if(tx)tx.textContent=(j.txids&&j.txids[0])||(j.paid_via?('via '+j.paid_via):'—');
        var dl=document.getElementById('walletDl');if(dl){dl.href='/api/entitlements/'+encodeURIComponent(TOK)+'/wallet.json';}
        var v=document.getElementById('verifyLink');if(v){v.setAttribute('data-live-inspect','/api/entitlements/'+encodeURIComponent(TOK));}
        var del=document.getElementById('deliveryLink');if(del){del.setAttribute('data-live-inspect','/api/delivery/'+encodeURIComponent(ORDER_ID)+'?access_token='+encodeURIComponent(TOK));}
        var file=document.getElementById('deliveryFile');if(file){file.href='/api/delivery/'+encodeURIComponent(ORDER_ID)+'?format=artifact&access_token='+encodeURIComponent(TOK);}
        var refLine=document.getElementById('referralLine');
        if(refLine && j.referral_url){ refLine.textContent='Your referral link: '+j.referral_url+' — 10% off for a friend, 10% credit for you.'; }
        var pack=document.getElementById('packStatus');
        if(pack){
          pack.textContent=j.deliveryReady?'Pack ready':(j.packGenerating?'Generating pack…':(j.fulfillmentStatus||'paid'));
        }
        if(j.deliveryReady){
          var aspeLine=document.getElementById('aspeStatusLine');
          if(aspeLine && !aspeLine.dataset.loaded){
            aspeLine.dataset.loaded='1';
            fetch('/api/autonomous-service/'+encodeURIComponent(ORDER_ID)+'/status?access_token='+encodeURIComponent(TOK),{cache:'no-store'})
              .then(function(r){return r.ok?r.json():null;})
              .then(function(d){
                if(d&&d.ok&&d.instance){
                  var inst=d.instance;
                  aspeLine.textContent='LIVE Workspace '+inst.workspaceId+' · Modules active: '+(inst.modulesActivated||[]).join(', ')+' · Cycles run: '+inst.cyclesExecuted+' · Schedule: '+(inst.schedule||'always-on');
                  var compCard=document.getElementById('postPayCompoundingCard');
                  var compList=document.getElementById('postPayCompoundingList');
                  if(compCard&&compList&&Array.isArray(inst.compoundingUpgrades)&&inst.compoundingUpgrades.length&&!compList.childElementCount){
                    compCard.style.display='block';
                    inst.compoundingUpgrades.slice(0,3).forEach(function(up){
                      var a=document.createElement('a');
                      a.className='cta';
                      a.style.background='#14132a';
                      a.style.color='#eaf0ff';
                      a.style.border='1px solid var(--line)';
                      a.style.fontSize='12.5px';
                      a.href='/checkout/?plan='+encodeURIComponent(up.id);
                      a.textContent=up.id+' ($'+up.priceUsd+') →';
                      a.title=up.reason||'';
                      compList.appendChild(a);
                    });
                  }
                }
              }).catch(function(){});
          }
          var aspeBtn=document.getElementById('aspeRunBtn');
          if(aspeBtn && !aspeBtn.dataset.bound){
            aspeBtn.dataset.bound='1';
            aspeBtn.addEventListener('click',function(){
              aspeBtn.disabled=true;
              fetch('/api/autonomous-service/'+encodeURIComponent(ORDER_ID)+'/run',{method:'POST',headers:{'Content-Type':'application/json','x-aspe-token':TOK},body:JSON.stringify({access_token:TOK})})
                .then(function(r){return r.json();})
                .then(function(d){
                  aspeBtn.disabled=false;
                  var out=document.getElementById('aspeLiveOut');
                  if(out){out.hidden=false;out.textContent=JSON.stringify(d.cycle||d,null,2);}
                  if(aspeLine&&d&&d.instance){aspeLine.textContent='LIVE Workspace '+d.instance.workspaceId+' · Modules active: '+(d.instance.modulesActivated||[]).join(', ')+' · Cycles run: '+d.instance.cyclesExecuted;}
                }).catch(function(){aspeBtn.disabled=false;});
            });
          }
          var body=document.getElementById('packBody');
          if(body && !body.dataset.loaded){
            body.dataset.loaded='1';
            fetch('/api/delivery/'+encodeURIComponent(ORDER_ID)+'?format=artifact&access_token='+encodeURIComponent(TOK),{cache:'no-store'})
              .then(function(r){return r.ok?r.text():'';})
              .then(function(text){
                if(!text) return;
                body.hidden=false;
                body.textContent=text;
              }).catch(function(){});
          }
          return;
        }
        setTimeout(poll,4000);
        return;
      }
      if(j.status==='expired')return;
      setTimeout(poll,5000);
    }).catch(function(){setTimeout(poll,5000);});
  }
  poll();
  function setAltMsg(t){var el=document.getElementById('altRailsMsg');if(el)el.textContent=t;}
  function showDoublePay(){var w=document.getElementById('doublePayWarn');if(w)w.style.display='block';}
  function showPaypalFail(title, body){
    var ban=document.getElementById('paypalFailBanner');
    var t=document.getElementById('paypalFailTitle');
    var b=document.getElementById('paypalFailBody');
    if(t&&title) t.textContent=title;
    if(b&&body) b.textContent=body;
    if(ban){ ban.style.display='block'; try{ ban.scrollIntoView({behavior:'smooth',block:'center'}); }catch(_){}}
    showDoublePay();
  }
  function paintPayPack(pack){
    var host=document.getElementById('payPackLinks'); if(!host||!pack||!pack.rails) return;
    var bits=[];
    if(pack.rails.btc&&pack.rails.btc.bip21) bits.push('<div>₿ BTC URI ready on this page</div>');
    if(pack.rails.paypal&&pack.rails.paypal.approveHref) bits.push('<div><a href="'+pack.rails.paypal.approveHref+'">Open PayPal approve →</a></div>');
    if(pack.rails.nowpayments&&pack.rails.nowpayments.invoiceUrl) bits.push('<div><a href="'+pack.rails.nowpayments.invoiceUrl+'">Open card/crypto invoice →</a></div>');
    host.innerHTML=bits.join('')||'No alternate rails armed yet.';
  }
  function startPaypal(){
    setAltMsg('Creating PayPal order…');
    fetch('/api/order/'+encodeURIComponent(ORDER_ID)+'/paypal/create',{
      method:'POST',headers:{'Content-Type':'application/json'},
      body:JSON.stringify({ access_token: TOK })
    }).then(function(r){return r.json().then(function(j){return {ok:r.ok,j:j};});}).then(function(res){
      if(!res.ok || !(res.j&&res.j.approveHref)){
        var fo=res.j&&res.j.failover;
        showPaypalFail('PayPal unavailable', (fo&&fo.message)||(res.j&&(res.j.detail||res.j.error))||'PayPal unavailable — use Bitcoin or card/crypto below.');
        setAltMsg((fo&&fo.message)||'PayPal unavailable — use Bitcoin above');
        return;
      }
      showDoublePay();
      setAltMsg('Redirecting securely to PayPal checkout…');
      if (typeof window.location.assign === 'function') {
        window.location.assign(res.j.approveHref);
      } else {
        window.open(res.j.approveHref, '_blank', 'noopener,noreferrer');
      }
    }).catch(function(e){
      showPaypalFail('PayPal error', String(e&&e.message||e)+' — Bitcoin invoice still works.');
      setAltMsg('PayPal error: '+(e&&e.message||e)+' — Bitcoin invoice still works');
    });
  }
  var payPaypalBtn=document.getElementById('payPaypalBtn');
  if(payPaypalBtn){payPaypalBtn.addEventListener('click',function(){ startPaypal(); });}
  var paypalFailRetry=document.getElementById('paypalFailRetry');
  if(paypalFailRetry){paypalFailRetry.addEventListener('click',function(){ startPaypal(); });}
  var paypalFailNow=document.getElementById('paypalFailNow');
  if(paypalFailNow){paypalFailNow.addEventListener('click',function(){ var b=document.getElementById('payNowBtn'); if(b) b.click(); });}
  var payCardBtn=document.getElementById('payCardBtn');
  if(payCardBtn){payCardBtn.addEventListener('click',function(){
    setAltMsg('Opening secure Visa / Mastercard / Apple Pay checkout…');
    fetch('/api/order/'+encodeURIComponent(ORDER_ID)+'/card/create',{
      method:'POST',headers:{'Content-Type':'application/json'},
      body:JSON.stringify({ access_token: TOK })
    }).then(function(r){return r.json().then(function(j){return {ok:r.ok,j:j};});}).then(function(res){
      if(res.ok && res.j && res.j.url){
        showDoublePay();
        setAltMsg('Redirecting to secure Card checkout ('+(res.j.provider||'card')+')…');
        window.location.assign(res.j.url);
        return;
      }
      var b=document.getElementById('payNowBtn'); if(b) b.click();
    }).catch(function(){
      startPaypal();
    });
  });}
  var payNowBtn=document.getElementById('payNowBtn');
  if(payNowBtn){payNowBtn.addEventListener('click',function(){
    setAltMsg('Creating NOWPayments invoice…');
    fetch('/api/order/'+encodeURIComponent(ORDER_ID)+'/nowpayments/create',{
      method:'POST',headers:{'Content-Type':'application/json'},
      body:JSON.stringify({ access_token: TOK, payCurrency: 'any' })
    }).then(function(r){return r.json().then(function(j){return {ok:r.ok,j:j};});}).then(function(res){
      if(!res.ok || !(res.j&&res.j.invoiceUrl)){
        var fo=res.j&&res.j.failover;
        setAltMsg((fo&&fo.message)||(res.j&&(res.j.detail||res.j.error))||'Card/crypto unavailable — use Bitcoin above');
        return;
      }
      showDoublePay();
      setAltMsg('Redirecting to NOWPayments…');
      window.location.href = res.j.invoiceUrl;
    }).catch(function(e){ setAltMsg('NOWPayments error: '+(e&&e.message||e)+' — Bitcoin invoice still works'); });
  });}
  var payPackBtn=document.getElementById('payPackBtn');
  if(payPackBtn){payPackBtn.addEventListener('click',function(){
    setAltMsg('Building multi-rail pay pack…');
    fetch('/api/order/'+encodeURIComponent(ORDER_ID)+'/pay-pack',{
      method:'POST',headers:{'Content-Type':'application/json'},
      body:JSON.stringify({ access_token: TOK, mint: true })
    }).then(function(r){return r.json().then(function(j){return {ok:r.ok,j:j};});}).then(function(res){
      if(!res.ok || !(res.j&&res.j.pack)){ setAltMsg((res.j&&(res.j.detail||res.j.error))||'Pay pack unavailable'); return; }
      paintPayPack(res.j.pack);
      setAltMsg('Pay pack ready — open one rail only.');
    }).catch(function(e){ setAltMsg('Pay pack error: '+(e&&e.message||e)); });
  });}
  try {
    var qs = new URLSearchParams(window.location.search||'');
    var paypalState = String(qs.get('paypal')||'').toLowerCase();
    if(paypalState==='return'){
      var token = qs.get('token') || qs.get('PayerID') || '';
      setAltMsg('Capturing PayPal payment…');
      fetch('/api/order/'+encodeURIComponent(ORDER_ID)+'/paypal/capture',{
        method:'POST',headers:{'Content-Type':'application/json'},
        body:JSON.stringify({ access_token: TOK, paypalOrderId: token || undefined })
      }).then(function(r){return r.json().then(function(j){return {ok:r.ok,j:j};});}).then(function(res){
        if(res.j&&res.j.ok){ setAltMsg('PayPal payment captured — activating…'); poll(); return; }
        var detail=(res.j&&(res.j.buyerMessage||res.j.detail||res.j.error))||'No PayPal payment was captured.';
        var fo=res.j&&res.j.failover;
        showPaypalFail('PayPal did not capture', (fo&&fo.message)||detail+' Continue with Bitcoin or card/crypto — order stays pending until a rail settles.');
        setAltMsg(detail);
      }).catch(function(){
        showPaypalFail('PayPal capture pending', 'No payment confirmed yet. Keep this page open, or pay with Bitcoin / card-crypto below.');
        setAltMsg('PayPal capture pending — keep this page open.');
      });
    } else if(paypalState==='cancel'){
      showPaypalFail(
        'PayPal cancelled or blocked',
        'Nothing was charged. If PayPal said you are logged into the seller account: log out of PayPal (or use a private window) and retry with a buyer account — or pay instantly with Bitcoin / card-crypto on this invoice.'
      );
      setAltMsg('PayPal cancelled — Bitcoin and card/crypto still work on this order.');
    } else if(qs.get('stripe')==='success' || qs.get('paddle')==='success' || qs.get('ls')==='success'){
      setAltMsg('Card payment received — confirming activation…');
      var _sTicks=0;
      var _sTimer=setInterval(function(){ _sTicks++; poll(); if(_sTicks>=12) clearInterval(_sTimer); }, 1000);
      poll();
    } else if(qs.get('stripe')==='cancel' || qs.get('paddle')==='cancel' || qs.get('ls')==='cancel'){
      showPaypalFail('Card payment cancelled', 'Nothing was charged. Pay with Bitcoin (-10%), PayPal, or retry Card below.');
    } else if(qs.get('np')==='success'){
      setAltMsg('NOWPayments return received — waiting for IPN settle…');
    } else if(qs.get('np')==='cancel'){
      showPaypalFail('Card/crypto cancelled', 'Nothing was charged. Pay with Bitcoin above, or retry card/crypto.');
    }
  } catch(_){}
  var saveEmailBtn=document.getElementById('saveEmailBtn');
  if(saveEmailBtn){saveEmailBtn.addEventListener('click',function(){
    var inp=document.getElementById('deliveryEmail');
    var msg=document.getElementById('emailSaveMsg');
    var email=String((inp&&inp.value)||'').trim().toLowerCase();
    if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)){ if(msg) msg.textContent='Enter a valid email.'; return; }
    fetch('/api/order/'+encodeURIComponent(ORDER_ID)+'/email',{
      method:'POST',headers:{'Content-Type':'application/json'},
      body:JSON.stringify({ email: email, access_token: TOK })
    }).then(function(r){return r.json().then(function(j){return {ok:r.ok,j:j};});}).then(function(res){
      if(!res.ok){ if(msg) msg.textContent=(res.j&&res.j.error)||'Could not save email'; return; }
      var lab=document.getElementById('buyerEmailLabel'); if(lab) lab.textContent=email;
      var card=document.getElementById('emailCaptureCard'); if(card) card.style.display='none';
      if(msg) msg.textContent='Email saved for delivery.';
    }).catch(function(e){ if(msg) msg.textContent='Save failed: '+(e&&e.message||e); });
  });}
  var gb=document.getElementById('giftBtn');
  if(gb){gb.addEventListener('click',function(){
    var out=document.getElementById('giftOut');
    var payload={ sku:'${jsStringEscape(o.serviceId || '')}', valueUsd:${Number(o.subtotal_fiat || 0)}, fromEmail:(document.getElementById('giftFrom')||{}).value||'', toEmail:(document.getElementById('giftTo')||{}).value||'', message:'Use ZeusAI on me', paidOrderId:ORDER_ID, accessToken:TOK };
    fetch('/api/gift/mint',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)}).then(function(r){return r.json();}).then(function(d){
      if(!out) return;
      if(d && d.ok!==false && d.code){ var url=location.origin+(d.redeemUrl||('/gift?c='+d.code)); out.innerHTML='<b>'+d.code+'</b> — share: <code>'+url+'</code>'; }
      else { out.textContent='Could not mint gift'+(d&&d.error?(': '+d.error):' — pay first, then mint'); }
    }).catch(function(e){ if(out) out.textContent='Gift mint failed: '+(e&&e.message||e); });
  });}
})();
</script></body></html>`;
}

// Escape a string for safe embedding inside a JavaScript single-quoted string
// literal. Prevents `</script>` and quote-injection breakouts and also blocks
// U+2028 / U+2029, which terminate JS lines but not HTML strings.
function jsStringEscape(s) {
  return String(s == null ? '' : s)
    .replace(/\\/g, '\\\\')
    .replace(/'/g, "\\'")
    .replace(/"/g, '\\"')
    .replace(/`/g, '\\`')
    .replace(/</g, '\\u003c')
    .replace(/>/g, '\\u003e')
    .replace(/&/g, '\\u0026')
    .replace(/\r/g, '\\r')
    .replace(/\n/g, '\\n')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029')
    .replace(/\u0000/g, '\\u0000');
}

function escapeHtml(s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

// ── Handler ─────────────────────────────────────────────────────────────────
async function handle(req, res, ctx) {
  const url = (req.url || '/').split('?')[0];

  // --- /api/checkout/create -------------------------------------------------
  if (url === '/api/checkout/create' && req.method === 'POST') {
    // Reject search/social crawlers (e.g. meta-webindexer following ?go=1 links) so bots
    // never mint fake PayPal or BTC invoices in production.
    const ua = String((req.headers && req.headers['user-agent']) || '');
    if (process.env.NODE_ENV !== 'test' && /meta-webindexer|facebookexternalhit|googlebot|bingbot|yandex|amazonbot|discordbot|telegrambot|twitterbot|ahrefsbot|semrushbot|mj12bot|bytespider|petalbot/i.test(ua)) {
      return sendJson(res, 403, { error: 'bot_checkout_blocked' }), true;
    }
    // ── #3 Idempotency-Key (forward-only): if the client sends an
    //    Idempotency-Key header, replay the prior 201 response for 24h
    //    instead of allocating a NEW BTC amount. Critical for sovereign
    //    BTC checkout where double-click would otherwise create two
    //    distinct receive addresses and fragment funds. Standards-aligned
    //    with Stripe / IETF draft-ietf-httpapi-idempotency-key.
    //
    //    The idempotency check is headers-only, so it runs BEFORE the rate
    //    limiter: a cached replay is not a "new" request and must never be
    //    throttled with a 429 (a retrying client would otherwise be told to
    //    back off from a response we already have on hand).
    const idemKey = String(req.headers['idempotency-key'] || req.headers['x-idempotency-key'] || '').slice(0, 128);
    if (idemKey) {
      const cached = _idempotencyGet(idemKey);
      if (cached) {
        return sendJson(res, cached.statusCode, cached.body, { 'Idempotent-Replay': '1' }), true;
      }
    }
    // Defense-in-depth: per-IP token bucket in front of order allocation.
    // Applied only after the idempotency replay short-circuit above.
    if (!_RATE_LIMIT_DISABLED && _checkoutLimiter) {
      const verdict = _checkoutLimiter(_clientIp(req));
      if (!verdict.ok) {
        return sendJson(res, 429, { error: 'rate_limited', retryAfter: verdict.retryAfter }, { 'Retry-After': String(verdict.retryAfter) }), true;
      }
    }
    const body = await readBody(req);
    if (body && typeof body === 'object') body.clientIp = _clientIp(req);
    const out = await createOrder(ctx, body);
    if (out.error) {
      return sendJson(res, out.status || 400, {
        error: out.error,
        reason: out.reason || undefined,
        mode: out.mode || undefined,
        contactHref: out.contactHref || undefined,
        serviceId: out.serviceId,
      }), true;
    }
    // Payment Innovation OS — optional pay-pack mint on create (?payPack=1 or body.payPack).
    let payPack = null;
    try {
      const wantPack = !!(body && (body.payPack === true || body.payPack === 1 || body.payPack === '1'))
        || /(?:^|[?&])payPack=1(?:&|$)/.test(String(req.url || ''));
      if (wantPack && out.order) {
        const pios = require('../commerce/payment-innovation-os');
        const ensured = await pios.ensurePayPack(out.order, {
          mint: true,
          selectedRail: body && body.rail,
        });
        persistOrder(out.order);
        payPack = ensured.pack;
      }
    } catch (_) { /* pay-pack best-effort */ }
    try {
      const tx = require('../commerce/transactional-email');
      const buyerEmail = String(out.order && out.order.buyer && out.order.buyer.email || '').trim().toLowerCase();
      if (tx && typeof tx.sendTransactional === 'function' && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(buyerEmail)) {
        let emailData = {
          orderId: out.order.orderId,
          checkout_url: out.order.checkout_url,
          amount_btc: out.order.amount_btc,
          btcAmount: out.order.amount_btc,
          btcAddress: out.order.receive_address || OWNER_BTC,
          serviceName: out.order.serviceName,
          priceUSD: out.order.subtotal_fiat,
        };
        try {
          const pios = require('../commerce/payment-innovation-os');
          emailData = Object.assign(emailData, pios.pendingEmailData(out.order, payPack));
        } catch (_) { /* keep BTC-only fallback */ }
        Promise.resolve(tx.sendTransactional({
          to: buyerEmail,
          template: 'payment_pending',
          data: emailData,
        })).catch(() => {});
      }
    } catch (_) {}
    // MobDial + DAMC closed-loop attribution (Telegram Dial Code → order)
    try {
      const dial = String(
        (body && (body.dial || body.ref || body.utm_content))
        || (out.order && out.order.meta && out.order.meta.dial)
        || ''
      ).trim().toUpperCase();
      if (dial.startsWith('UDIAL-') && out.order) {
        if (!(out.order.mobdial && out.order.mobdial.attributed)) {
          const damc = require('../commerce/dial-attributed-money-continuum');
          damc.attributeCreate(out.order, dial);
        }
        out.order.mobdial = Object.assign({}, out.order.mobdial || {}, {
          code: dial, attributed: true, protocol: 'MDB/1.0', continuum: 'DAMC/1.0',
        });
        out.order.meta = Object.assign({}, out.order.meta || {}, { dial, damc: 'DAMC/1.0' });
      }
    } catch (_) { /* mobdial best-effort */ }
    if (idemKey) _idempotencySet(idemKey, 201, out.order);
    try {
      const kpiOs = require('../../backend/modules/autonomous-kpi-os');
      if (kpiOs && typeof kpiOs.recordCheckout === 'function' && out.order) {
        kpiOs.recordCheckout({
          ua: String((req.headers && req.headers['user-agent']) || ''),
          sku: out.order.serviceId,
          rail: String((body && body.rail) || 'btc').toLowerCase(),
          source: String((body && (body.ref || body.utm_source)) || '').trim() || null,
          utmCampaign: String((body && body.utm_campaign) || '').trim() || null,
        });
      }
    } catch (_) {}
    const responseOrder = payPack
      ? Object.assign({}, out.order, { pay_pack: payPack, protocol_pios: 'PIOS/1.0' })
      : out.order;
    return sendJson(res, 201, responseOrder), true;
  }

  // --- /checkout/:orderId/qr.svg (BIP-21 QR — under /checkout/ nginx pin) ---
  const mCheckoutQr = url.match(/^\/checkout\/([a-zA-Z0-9_-]{6,64})\/qr\.svg$/);
  if (mCheckoutQr && req.method === 'GET') {
    const order = ORDERS.get(mCheckoutQr[1]);
    if (!order) { res.writeHead(404, { 'Content-Type': 'text/plain' }); res.end('Order not found'); return true; }
    try {
      const svg = await qrSvg(order.bip21 || `bitcoin:${order.receive_address || OWNER_BTC}`);
      res.writeHead(200, {
        'Content-Type': 'image/svg+xml; charset=utf-8',
        'Cache-Control': 'public, max-age=60',
        'X-Unicorn-Commerce': '1',
      });
      res.end(svg);
    } catch (e) {
      res.writeHead(500, { 'Content-Type': 'text/plain' });
      res.end('qr_failed');
    }
    return true;
  }

  // --- /checkout/:orderId (HTML) -------------------------------------------
  // CRITICAL: render the HTML BEFORE calling writeHead so any template error
  // (see historical `${TOK}` ReferenceError) surfaces as a 500 with a proper
  // body instead of a half-written response that later throws
  // ERR_HTTP_HEADERS_SENT and hangs the connection through nginx.
  const mCheckout = url.match(/^\/checkout\/([a-zA-Z0-9_-]{6,64})$/);
  if (mCheckout && req.method === 'GET') {
    const order = ORDERS.get(mCheckout[1]);
    if (!order) { res.writeHead(404, { 'Content-Type': 'text/plain' }); res.end('Order not found'); return true; }
    let html;
    try {
      const nonce = (ctx && ctx.nonce) || String(req.headers['x-csp-nonce'] || '');
      html = checkoutHtml(order, { nonce });
    } catch (e) {
      console.warn('[commerce] checkoutHtml render error for ' + mCheckout[1] + ':', e && e.message);
      if (!res.headersSent) {
        res.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' });
        res.end('Checkout page temporarily unavailable — order ' + mCheckout[1] + ' exists; please refresh.');
      }
      return true;
    }
    const hdrs = { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'X-Unicorn-Commerce': '1' };
    const nonceOut = (ctx && ctx.nonce) || String(req.headers['x-csp-nonce'] || '');
    if (nonceOut) hdrs['X-CSP-Nonce'] = nonceOut;
    res.writeHead(200, hdrs);
    res.end(html);
    _fireFunnel('checkout_open', { serviceId: order.serviceId, value: order.subtotal_fiat });
    _metricInc('checkout_open');
    return true;
  }

  // --- /api/checkout/:orderId/qr.svg → first-party QR renderer -------------
  const mQr = url.match(/^\/api\/checkout\/([a-zA-Z0-9_-]{6,64})\/qr\.svg$/);
  if (mQr && req.method === 'GET') {
    const order = ORDERS.get(mQr[1]);
    if (!order) { res.writeHead(404); res.end(); return true; }
    const svg = await qrSvg(order.bip21);
    res.writeHead(200, { 'Content-Type': 'image/svg+xml; charset=utf-8', 'Cache-Control': 'public, max-age=60' });
    res.end(svg); return true;
  }

  // --- /api/order/:orderId/email (attach delivery email after invoice mint) -
  const mEmail = url.match(/^\/api\/order\/([a-zA-Z0-9_-]{6,64})\/email$/);
  if (mEmail && req.method === 'POST') {
    const order = ORDERS.get(mEmail[1]);
    if (!order) return sendJson(res, 404, { error: 'order_not_found' }), true;
    const body = await readBody(req);
    const token = String((body && body.access_token) || '').trim();
    if (!token || token !== String(order.access_token || '')) {
      return sendJson(res, 401, { error: 'invalid_access_token' }), true;
    }
    const nextEmail = String((body && body.email) || '').trim().toLowerCase().slice(0, 254);
    if (!EMAIL_RE.test(nextEmail)) return sendJson(res, 400, { error: 'invalid_email' }), true;
    order.buyer = order.buyer || {};
    order.buyer.email = nextEmail;
    persistOrder(order);
    return sendJson(res, 200, { ok: true, orderId: order.orderId, email: nextEmail }), true;
  }

  // --- /api/order/:orderId/pay-pack — unified multi-rail session (PIOS/1.0)
  const mPayPack = url.match(/^\/api\/order\/([a-zA-Z0-9_-]{6,64})\/pay-pack$/);
  if (mPayPack && (req.method === 'GET' || req.method === 'POST')) {
    const order = ORDERS.get(mPayPack[1]);
    if (!order) return sendJson(res, 404, { error: 'order_not_found' }), true;
    let body = {};
    if (req.method === 'POST') {
      try { body = await readBody(req); } catch (_) { body = {}; }
    } else {
      try {
        const u = new URL(req.url || '', 'http://local');
        body = {
          access_token: u.searchParams.get('access_token') || '',
          mint: u.searchParams.get('mint') !== '0',
          selectedRail: u.searchParams.get('rail') || undefined,
        };
      } catch (_) {}
    }
    const token = String((body && body.access_token) || '').trim();
    if (!token || token !== String(order.access_token || '')) {
      return sendJson(res, 401, { error: 'invalid_access_token' }), true;
    }
    try {
      const pios = require('../commerce/payment-innovation-os');
      const mint = body.mint !== false && body.mint !== 0 && body.mint !== '0';
      const ensured = await pios.ensurePayPack(order, {
        mint,
        selectedRail: body.selectedRail || body.rail,
        payCurrency: body.payCurrency || 'any',
      });
      persistOrder(order);
      return sendJson(res, 200, {
        ok: true,
        protocol: pios.PROTOCOL,
        pack: ensured.pack,
        minted: ensured.minted,
        errors: ensured.errors,
        failover: ensured.errors && ensured.errors.length
          ? pios.failoverPlan((ensured.errors[0] && ensured.errors[0].rail) || 'alt', ensured.pack.armed)
          : null,
      }), true;
    } catch (e) {
      return sendJson(res, 502, { error: 'pay_pack_failed', detail: String(e && e.message || e).slice(0, 200) }), true;
    }
  }

  // --- /api/order/:orderId/paypal/create — optional PayPal rail (BTC remains primary)
  const mPaypalCreate = url.match(/^\/api\/order\/([a-zA-Z0-9_-]{6,64})\/paypal\/create$/);
  if (mPaypalCreate && req.method === 'POST') {
    const order = ORDERS.get(mPaypalCreate[1]);
    if (!order) return sendJson(res, 404, { error: 'order_not_found' }), true;
    if (order.status !== 'pending') return sendJson(res, 409, { error: 'order_not_pending', status: order.status }), true;
    const body = await readBody(req);
    const token = String((body && body.access_token) || '').trim();
    if (!token || token !== String(order.access_token || '')) {
      return sendJson(res, 401, { error: 'invalid_access_token' }), true;
    }
    try {
      const alt = require('../commerce/alt-rails-os');
      if (!alt.isPaypalArmed()) return sendJson(res, 503, { error: 'paypal_not_configured' }), true;
      const created = await alt.createPaypalOrderForSovereign(order);
      order.meta = Object.assign({}, order.meta || {}, {
        paypalOrderId: created.paypalOrderId,
        paypalApproveHref: created.approveHref,
        selectedRail: 'paypal',
        settlementProvider: 'paypal',
      });
      try {
        require('../commerce/invoice-attribution').stampOpen(order, {
          requestedRail: 'paypal',
          provider: 'paypal',
          transactionId: created.paypalOrderId,
          paymentStatus: 'waiting',
        });
      } catch (_) { /* attribution is recorded again at settle */ }
      try {
        const pios = require('../commerce/payment-innovation-os');
        pios.recordTelemetry({ type: 'rail_start', rail: 'paypal', orderId: order.orderId });
      } catch (_) {}
      persistOrder(order);
      return sendJson(res, 200, created), true;
    } catch (e) {
      try {
        const pios = require('../commerce/payment-innovation-os');
        const fo = pios.failoverPlan('paypal');
        return sendJson(res, 502, {
          error: 'paypal_create_failed',
          detail: String(e && e.message || e).slice(0, 200),
          failover: fo,
        }), true;
      } catch (_) {}
      return sendJson(res, 502, { error: 'paypal_create_failed', detail: String(e && e.message || e).slice(0, 200) }), true;
    }
  }

  // --- /api/order/:orderId/paypal/capture — after buyer returns from PayPal
  const mPaypalCapture = url.match(/^\/api\/order\/([a-zA-Z0-9_-]{6,64})\/paypal\/capture$/);
  if (mPaypalCapture && req.method === 'POST') {
    const order = ORDERS.get(mPaypalCapture[1]);
    if (!order) return sendJson(res, 404, { error: 'order_not_found' }), true;
    const body = await readBody(req);
    const token = String((body && body.access_token) || '').trim();
    if (!token || token !== String(order.access_token || '')) {
      return sendJson(res, 401, { error: 'invalid_access_token' }), true;
    }
    if (order.status === 'paid') {
      return sendJson(res, 200, { ok: true, duplicate: true, orderId: order.orderId, status: 'paid' }), true;
    }
    // Validate order state BEFORE capturing irreversible PayPal funds
    if (order.status !== 'pending' && order.status !== 'expired') {
      return sendJson(res, 409, { ok: false, error: 'order_not_capturable', status: order.status }), true;
    }
    try {
      const alt = require('../commerce/alt-rails-os');
      const paypalOrderId = String((body && body.paypalOrderId) || (order.meta && order.meta.paypalOrderId) || '').trim();
      const cap = await alt.capturePaypalOrder(paypalOrderId);
      const captureCustomId = String(cap.custom_id || cap.customId || '').trim();
      const captureReferenceId = String(cap.reference_id || cap.referenceId || '').trim();
      if (captureCustomId !== order.orderId && captureReferenceId !== order.orderId) {
        throw new Error('paypal_capture_order_mismatch');
      }
      const expectedAmount = Number(order.subtotal_fiat || 0);
      const capturedAmount = Number(cap.amount);
      if (!Number.isFinite(capturedAmount) || Math.abs(capturedAmount - expectedAmount) > 0.01) {
        throw new Error('paypal_capture_amount_mismatch');
      }
      const expectedCurrency = String(order.currency || 'USD').toUpperCase();
      if (String(cap.currency || '').toUpperCase() !== expectedCurrency) {
        throw new Error('paypal_capture_currency_mismatch');
      }
      const settled = markOrderPaidFromProvider(order.orderId, {
        provider: 'paypal',
        providerRef: cap.captureId || paypalOrderId,
        paypalOrderId,
        meta: {
          captureStatus: cap.status,
          amount: cap.amount,
          currency: cap.currency,
          custom_id: cap.custom_id || null,
          reference_id: cap.reference_id || null,
        },
      });
      return sendJson(res, settled.ok ? 200 : 409, settled), true;
    } catch (e) {
      const detail = String(e && e.message || e).slice(0, 200);
      const code = /incomplete|not_configured|invalid_|mismatch|missing/.test(detail) ? 402 : 502;
      let buyerMessage = null;
      let failover = null;
      try {
        const alt = require('../commerce/alt-rails-os');
        const classified = alt.classifyPaypalBuyerError && alt.classifyPaypalBuyerError(detail);
        if (classified) buyerMessage = classified.message;
      } catch (_) {}
      try {
        const pios = require('../commerce/payment-innovation-os');
        failover = pios.failoverPlan('paypal');
        if (!buyerMessage && failover) buyerMessage = failover.message;
      } catch (_) {}
      return sendJson(res, code, {
        error: 'paypal_capture_failed',
        detail,
        buyerMessage: buyerMessage || 'No PayPal payment was captured. Your order is still pending — use Bitcoin or card/crypto on this invoice.',
        failover,
      }), true;
    }
  }

  // --- /api/order/:orderId/nowpayments/create — hosted invoice redirect
  const mNpCreate = url.match(/^\/api\/order\/([a-zA-Z0-9_-]{6,64})\/nowpayments\/create$/);
  if (mNpCreate && req.method === 'POST') {
    const order = ORDERS.get(mNpCreate[1]);
    if (!order) return sendJson(res, 404, { error: 'order_not_found' }), true;
    if (order.status !== 'pending') return sendJson(res, 409, { error: 'order_not_pending', status: order.status }), true;
    const body = await readBody(req);
    const token = String((body && body.access_token) || '').trim();
    if (!token || token !== String(order.access_token || '')) {
      return sendJson(res, 401, { error: 'invalid_access_token' }), true;
    }
    try {
      const alt = require('../commerce/alt-rails-os');
      if (!alt.isNowPaymentsArmed()) return sendJson(res, 503, { error: 'nowpayments_not_configured' }), true;
      const created = await alt.createNowPaymentsInvoiceForSovereign(order, {
        payCurrency: (body && body.payCurrency) || 'any',
      });
      const requested = require('../commerce/invoice-attribution').requestedRail(order, body) === 'card'
        ? 'card'
        : 'nowpayments';
      order.meta = Object.assign({}, order.meta || {}, {
        nowpaymentsInvoiceId: created.invoiceId,
        nowpaymentsInvoiceUrl: created.invoiceUrl,
        nowpaymentsStatus: 'waiting',
        selectedRail: requested,
        settlementProvider: 'nowpayments',
      });
      try {
        require('../commerce/invoice-attribution').stampOpen(order, {
          requestedRail: requested,
          provider: 'nowpayments',
          transactionId: created.invoiceId,
          paymentStatus: 'waiting',
        });
      } catch (_) { /* attribution is recorded again at settle */ }
      try {
        const pios = require('../commerce/payment-innovation-os');
        pios.recordTelemetry({ type: 'rail_start', rail: 'nowpayments', orderId: order.orderId });
      } catch (_) {}
      persistOrder(order);
      return sendJson(res, 200, created), true;
    } catch (e) {
      try {
        const pios = require('../commerce/payment-innovation-os');
        const fo = pios.failoverPlan('nowpayments');
        return sendJson(res, 502, {
          error: 'nowpayments_create_failed',
          detail: String(e && e.message || e).slice(0, 200),
          failover: fo,
        }), true;
      } catch (_) {}
      return sendJson(res, 502, { error: 'nowpayments_create_failed', detail: String(e && e.message || e).slice(0, 200) }), true;
    }
  }

  // --- /api/order/:orderId/card/create — Self-Healing Smart Card Router
  // Routes Card / Apple Pay / Google Pay to the best live rail with instant failover:
  //   Paddle (MoR) → LemonSqueezy (MoR) → Stripe → PayPal Guest Card → NOWPayments
  const mCardCreate = url.match(/^\/api\/order\/([a-zA-Z0-9_-]{6,64})\/card\/create$/);
  if (mCardCreate && req.method === 'POST') {
    const t0 = Date.now();
    const order = ORDERS.get(mCardCreate[1]);
    if (!order) return sendJson(res, 404, { error: 'order_not_found' }), true;
    if (order.status !== 'pending') {
      return sendJson(res, 409, { error: 'order_not_pending', status: order.status }), true;
    }
    const body = await readBody(req);
    const tok = String((body && body.access_token) || req.headers['x-order-token'] || '');
    if (!tok || !timingSafeEqStr(tok, String(order.access_token || ''))) {
      return sendJson(res, 401, { error: 'unauthorized' }), true;
    }
    try {
      const alt = require('../commerce/alt-rails-os');
      const routed = await alt.createSmartCardCheckoutForSovereign(order, {
        email: (body && body.email) || (order.buyer && order.buyer.email) || null,
        httpsRequest: ctx && ctx._cardHttpsRequest,
      });
      const metaPatch = { selectedRail: 'card', settlementProvider: routed.provider };
      if (routed.provider === 'paddle') {
        metaPatch.paddleTransactionId = routed.refId;
        metaPatch.paddleCheckoutUrl = routed.url;
      } else if (routed.provider === 'lemonsqueezy') {
        metaPatch.lemonCheckoutId = routed.refId;
        metaPatch.lemonCheckoutUrl = routed.url;
      } else if (routed.provider === 'stripe') {
        metaPatch.stripeSessionId = routed.refId;
        metaPatch.stripeCheckoutUrl = routed.url;
      } else if (routed.provider === 'paypal') {
        metaPatch.paypalOrderId = routed.refId;
        metaPatch.paypalApproveHref = routed.url;
      } else if (routed.provider === 'nowpayments') {
        metaPatch.nowpaymentsInvoiceId = routed.refId;
        metaPatch.nowpaymentsInvoiceUrl = routed.url;
      }
      order.meta = Object.assign({}, order.meta || {}, metaPatch);
      try {
        require('../commerce/invoice-attribution').stampOpen(order, {
          requestedRail: 'card',
          provider: routed.provider,
          transactionId: routed.refId,
          paymentStatus: 'waiting',
        });
      } catch (_) {}
      try {
        require('../commerce/payment-innovation-os').recordTelemetry({
          type: 'smart_card_route',
          rail: routed.provider,
          failoverAttempts: routed.attempts.length,
          orderId: order.orderId,
        });
      } catch (_) {}
      persistOrder(order);
      _recordRailTelemetry('smart-card-' + routed.provider, true, Date.now() - t0, 'session_created');
      return sendJson(res, 200, {
        ok: true,
        provider: routed.provider,
        merchantOfRecord: !!routed.merchantOfRecord,
        url: routed.url,
        refId: routed.refId,
        failoverAttempts: routed.attempts,
        orderId: order.orderId,
      }), true;
    } catch (e) {
      const detail = String((e && e.message) || e).slice(0, 200);
      _recordRailTelemetry('smart-card', false, Date.now() - t0, detail);
      let failover = null;
      try { failover = require('../commerce/payment-innovation-os').failoverPlan('card'); } catch (_) {}
      return sendJson(res, 503, {
        error: 'card_rails_unavailable',
        detail,
        attempts: (e && e.attempts) || [],
        fallbackRail: 'btc',
        failover,
      }), true;
    }
  }

  // --- /api/order/:orderId/paddle/create — Paddle Billing v2 (Merchant of Record)
  const mPaddleCreate = url.match(/^\/api\/order\/([a-zA-Z0-9_-]{6,64})\/paddle\/create$/);
  if (mPaddleCreate && req.method === 'POST') {
    const order = ORDERS.get(mPaddleCreate[1]);
    if (!order) return sendJson(res, 404, { error: 'order_not_found' }), true;
    if (order.status !== 'pending') return sendJson(res, 409, { error: 'order_not_pending', status: order.status }), true;
    const body = await readBody(req);
    const tok = String((body && body.access_token) || req.headers['x-order-token'] || '');
    if (!tok || !timingSafeEqStr(tok, String(order.access_token || ''))) {
      return sendJson(res, 401, { error: 'unauthorized' }), true;
    }
    const alt = require('../commerce/alt-rails-os');
    if (!alt.isPaddleSettleReady()) {
      return sendJson(res, 503, { error: 'paddle_not_configured', fallbackRail: 'card' }), true;
    }
    try {
      const created = await alt.createPaddleTransactionForSovereign(order, {
        httpsRequest: ctx && ctx._paddleHttpsRequest,
      });
      order.meta = Object.assign({}, order.meta || {}, {
        paddleTransactionId: created.transactionId,
        paddleCheckoutUrl: created.url,
        selectedRail: 'card',
        settlementProvider: 'paddle',
      });
      persistOrder(order);
      return sendJson(res, 200, created), true;
    } catch (e) {
      return sendJson(res, 502, { error: 'paddle_create_failed', detail: String((e && e.message) || e).slice(0, 200) }), true;
    }
  }

  // --- /api/webhooks/paddle — HMAC-SHA256 verified Paddle Billing v2 webhook
  if (url === '/api/webhooks/paddle' && req.method === 'POST') {
    const rawRes = await readRawBody(req, 256 * 1024);
    if (!rawRes.ok) {
      return sendJson(res, rawRes.tooLarge ? 413 : 400, { error: rawRes.tooLarge ? 'payload_too_large' : 'body_read_failed' }), true;
    }
    const alt = require('../commerce/alt-rails-os');
    const secret = String(process.env.PADDLE_WEBHOOK_SECRET || '').trim();
    const allowInsecure = process.env.UNICORN_WEBHOOKS_INSECURE === '1' && process.env.NODE_ENV !== 'production';
    if (secret) {
      const sigCheck = alt.verifyPaddleWebhookSignature(rawRes.buf, req.headers['paddle-signature'], secret);
      if (!sigCheck.ok) return sendJson(res, 401, { error: sigCheck.error || 'invalid_paddle_signature' }), true;
    } else if (!allowInsecure) {
      return sendJson(res, 401, { error: 'paddle_webhook_secret_not_configured' }), true;
    }
    let evt = null;
    try { evt = JSON.parse(rawRes.buf.toString('utf8') || '{}'); } catch (_) {
      return sendJson(res, 400, { error: 'invalid_json' }), true;
    }
    const evtId = String((evt && evt.event_id) || '');
    if (evtId) {
      if (SEEN_PADDLE_EVENTS.has(evtId)) {
        return sendJson(res, 200, { received: true, ok: true, duplicate: true, eventId: evtId }), true;
      }
      SEEN_PADDLE_EVENTS.add(evtId);
      if (SEEN_PADDLE_EVENTS.size > 2000) SEEN_PADDLE_EVENTS.delete(SEEN_PADDLE_EVENTS.values().next().value);
    }
    const evtType = String((evt && evt.event_type) || '');
    const data = (evt && evt.data) || {};
    const custom = (data && data.custom_data) || {};
    let orderId = String(custom.orderId || '').trim();
    let order = orderId ? ORDERS.get(orderId) : null;
    if (!order && data.id) {
      for (const cand of ORDERS.values()) {
        if (cand.meta && cand.meta.paddleTransactionId === data.id) {
          order = cand;
          orderId = cand.orderId;
          break;
        }
      }
    }
    if (evtType === 'transaction.completed' || evtType === 'transaction.paid') {
      if (!order) return sendJson(res, 200, { received: true, ok: true, unmatched: true }), true;
      const totals = (data.details && data.details.totals) || {};
      const subtotalCents = totals.subtotal != null ? Number(totals.subtotal) : (totals.total != null ? Number(totals.total) : null);
      const expectedUsd = Number(order.subtotal_fiat || 0);
      if (subtotalCents != null && Number.isFinite(subtotalCents) && expectedUsd > 0) {
        const receivedUsd = subtotalCents / 100;
        if (receivedUsd + 0.05 < expectedUsd) {
          return sendJson(res, 402, { error: 'provider_amount_mismatch', expectedAmountUsd: expectedUsd, receivedAmountUsd: receivedUsd }), true;
        }
      }
      const customerEmail = String((data.customer && data.customer.email) || custom.email || '').trim().toLowerCase();
      if (customerEmail && (!order.buyer || !order.buyer.email)) {
        order.buyer = Object.assign({}, order.buyer || {}, { email: customerEmail });
      }
      const settled = markOrderPaidFromProvider(order.orderId, {
        provider: 'paddle',
        providerRef: data.id || evtId,
        confirmations: 1,
        meta: { paddleTransactionId: data.id || null, paddleEventId: evtId || null, merchantOfRecord: true },
      });
      return sendJson(res, 200, { received: true, ok: !!settled.ok, orderId: order.orderId, status: settled.status || order.status }), true;
    }
    if (evtType === 'adjustment.created' && String(data.action || '').toLowerCase() === 'refund') {
      if (order) {
        const revoked = revokeOrderFromProvider(order.orderId, {
          provider: 'paddle',
          providerRef: data.id || evtId,
          reason: 'paddle_refund',
        });
        return sendJson(res, 200, { received: true, ok: !!revoked.ok, revoked: true, orderId: order.orderId }), true;
      }
    }
    return sendJson(res, 200, { received: true, ok: true, eventType: evtType }), true;
  }

  // --- /api/order/:orderId/lemonsqueezy/create — LemonSqueezy (Merchant of Record)
  const mLsCreate = url.match(/^\/api\/order\/([a-zA-Z0-9_-]{6,64})\/lemonsqueezy\/create$/);
  if (mLsCreate && req.method === 'POST') {
    const order = ORDERS.get(mLsCreate[1]);
    if (!order) return sendJson(res, 404, { error: 'order_not_found' }), true;
    if (order.status !== 'pending') return sendJson(res, 409, { error: 'order_not_pending', status: order.status }), true;
    const body = await readBody(req);
    const tok = String((body && body.access_token) || req.headers['x-order-token'] || '');
    if (!tok || !timingSafeEqStr(tok, String(order.access_token || ''))) {
      return sendJson(res, 401, { error: 'unauthorized' }), true;
    }
    const alt = require('../commerce/alt-rails-os');
    if (!alt.isLemonSqueezySettleReady()) {
      return sendJson(res, 503, { error: 'lemonsqueezy_not_configured', fallbackRail: 'card' }), true;
    }
    try {
      const created = await alt.createLemonSqueezyCheckoutForSovereign(order, {
        email: (body && body.email) || (order.buyer && order.buyer.email) || null,
        httpsRequest: ctx && ctx._lemonHttpsRequest,
      });
      order.meta = Object.assign({}, order.meta || {}, {
        lemonCheckoutId: created.checkoutId,
        lemonCheckoutUrl: created.url,
        selectedRail: 'card',
        settlementProvider: 'lemonsqueezy',
      });
      persistOrder(order);
      return sendJson(res, 200, created), true;
    } catch (e) {
      return sendJson(res, 502, { error: 'lemonsqueezy_create_failed', detail: String((e && e.message) || e).slice(0, 200) }), true;
    }
  }

  // --- /api/webhooks/lemonsqueezy — HMAC-SHA256 verified LemonSqueezy webhook
  if (url === '/api/webhooks/lemonsqueezy' && req.method === 'POST') {
    const rawRes = await readRawBody(req, 256 * 1024);
    if (!rawRes.ok) {
      return sendJson(res, rawRes.tooLarge ? 413 : 400, { error: rawRes.tooLarge ? 'payload_too_large' : 'body_read_failed' }), true;
    }
    const alt = require('../commerce/alt-rails-os');
    const secret = String(process.env.LEMONSQUEEZY_WEBHOOK_SECRET || '').trim();
    const allowInsecure = process.env.UNICORN_WEBHOOKS_INSECURE === '1' && process.env.NODE_ENV !== 'production';
    if (secret) {
      const sigCheck = alt.verifyLemonSqueezyWebhookSignature(rawRes.buf, req.headers['x-signature'], secret);
      if (!sigCheck.ok) return sendJson(res, 401, { error: sigCheck.error || 'invalid_lemonsqueezy_signature' }), true;
    } else if (!allowInsecure) {
      return sendJson(res, 401, { error: 'lemonsqueezy_webhook_secret_not_configured' }), true;
    }
    let evt = null;
    try { evt = JSON.parse(rawRes.buf.toString('utf8') || '{}'); } catch (_) {
      return sendJson(res, 400, { error: 'invalid_json' }), true;
    }
    const meta = (evt && evt.meta) || {};
    const evtName = String(meta.event_name || '');
    const data = (evt && evt.data) || {};
    const attrs = (data && data.attributes) || {};
    const evtId = `${evtName}:${data.id || ''}:${attrs.updated_at || ''}`;
    if (data.id) {
      if (SEEN_LEMON_EVENTS.has(evtId)) {
        return sendJson(res, 200, { received: true, ok: true, duplicate: true, eventId: evtId }), true;
      }
      SEEN_LEMON_EVENTS.add(evtId);
      if (SEEN_LEMON_EVENTS.size > 2000) SEEN_LEMON_EVENTS.delete(SEEN_LEMON_EVENTS.values().next().value);
    }
    const custom = (meta && meta.custom_data) || {};
    const orderId = String(custom.orderId || '').trim();
    const order = orderId ? ORDERS.get(orderId) : null;
    if (evtName === 'order_created' && String(attrs.status || '').toLowerCase() === 'paid') {
      if (!order) return sendJson(res, 200, { received: true, ok: true, unmatched: true }), true;
      const expectedUsd = Number(order.subtotal_fiat || 0);
      const subtotalCents = attrs.subtotal_usd != null ? Number(attrs.subtotal_usd) : (attrs.total_usd != null ? Number(attrs.total_usd) : null);
      if (subtotalCents != null && Number.isFinite(subtotalCents) && expectedUsd > 0 && (subtotalCents / 100) + 0.05 < expectedUsd) {
        return sendJson(res, 402, { error: 'provider_amount_mismatch', expectedAmountUsd: expectedUsd, receivedAmountUsd: subtotalCents / 100 }), true;
      }
      const userEmail = String(attrs.user_email || '').trim().toLowerCase();
      if (userEmail && (!order.buyer || !order.buyer.email)) {
        order.buyer = Object.assign({}, order.buyer || {}, { email: userEmail });
      }
      const settled = markOrderPaidFromProvider(order.orderId, {
        provider: 'lemonsqueezy',
        providerRef: String(data.id || attrs.identifier || evtId),
        confirmations: 1,
        meta: { lemonOrderId: data.id || null, lemonIdentifier: attrs.identifier || null, merchantOfRecord: true },
      });
      return sendJson(res, 200, { received: true, ok: !!settled.ok, orderId: order.orderId, status: settled.status || order.status }), true;
    }
    if (evtName === 'order_refunded' && order) {
      const revoked = revokeOrderFromProvider(order.orderId, {
        provider: 'lemonsqueezy',
        providerRef: String(data.id || evtId),
        reason: 'lemonsqueezy_refund',
      });
      return sendJson(res, 200, { received: true, ok: !!revoked.ok, revoked: true, orderId: order.orderId }), true;
    }
    return sendJson(res, 200, { received: true, ok: true, eventType: evtName }), true;
  }

  // --- /api/order/:orderId/stripe/create — native Stripe Checkout (Card · Apple Pay · Google Pay)
  const mStripeCreate = url.match(/^\/api\/order\/([a-zA-Z0-9_-]{6,64})\/stripe\/create$/);
  if (mStripeCreate && req.method === 'POST') {
    const t0 = Date.now();
    const order = ORDERS.get(mStripeCreate[1]);
    if (!order) return sendJson(res, 404, { error: 'order_not_found' }), true;
    if (order.status !== 'pending') {
      return sendJson(res, 409, { error: 'order_not_pending', status: order.status }), true;
    }
    const body = await readBody(req);
    const tok = String((body && body.access_token) || req.headers['x-order-token'] || '');
    if (!tok || !timingSafeEqStr(tok, String(order.access_token || ''))) {
      return sendJson(res, 401, { error: 'unauthorized' }), true;
    }
    const alt = require('../commerce/alt-rails-os');
    if (!alt.isStripeSettleReady()) {
      const reason = !alt.isStripeArmed() ? 'missing_secret_key' : 'missing_webhook_secret';
      let failover = null;
      try { failover = require('../commerce/payment-innovation-os').failoverPlan('stripe'); } catch (_) {}
      return sendJson(res, 503, {
        error: 'stripe_not_configured',
        reason,
        fallbackRail: alt.isNowPaymentsArmed() ? 'nowpayments' : 'btc',
        failover,
      }), true;
    }
    try {
      const created = await alt.createStripeCheckoutSessionForSovereign(order, {
        email: (body && body.email) || (order.buyer && order.buyer.email) || null,
        httpsRequest: ctx && ctx._stripeHttpsRequest,
      });
      order.meta = Object.assign({}, order.meta || {}, {
        stripeSessionId: created.sessionId,
        stripeCheckoutUrl: created.url,
        stripeStatus: created.paymentStatus,
        selectedRail: 'card',
        settlementProvider: 'stripe',
      });
      try {
        require('../commerce/invoice-attribution').stampOpen(order, {
          requestedRail: 'card',
          provider: 'stripe',
          transactionId: created.sessionId,
          paymentStatus: 'waiting',
        });
      } catch (_) {}
      persistOrder(order);
      _recordRailTelemetry('stripe-gateway', true, Date.now() - t0, 'session_created');
      return sendJson(res, 200, {
        ok: true,
        provider: 'stripe',
        sessionId: created.sessionId,
        url: created.url,
        orderId: order.orderId,
      }), true;
    } catch (e) {
      const detail = String(e && e.message || e).slice(0, 200);
      _recordRailTelemetry('stripe-gateway', false, Date.now() - t0, detail);
      let failover = null;
      try { failover = require('../commerce/payment-innovation-os').failoverPlan('stripe'); } catch (_) {}
      return sendJson(res, 502, { error: 'stripe_create_failed', detail, failover }), true;
    }
  }

  // --- /api/webhooks/stripe — unified HMAC-SHA256 verified Stripe webhook (sovereign + portal)
  if (url === '/api/webhooks/stripe' && req.method === 'POST') {
    const rawRes = await readRawBody(req, 256 * 1024);
    if (!rawRes.ok) {
      return sendJson(res, rawRes.tooLarge ? 413 : 400, { error: rawRes.tooLarge ? 'payload_too_large' : 'body_read_failed' }), true;
    }
    const alt = require('../commerce/alt-rails-os');
    const secret = String(process.env.STRIPE_WEBHOOK_SECRET || '').trim();
    const allowInsecure = process.env.UNICORN_WEBHOOKS_INSECURE === '1' && process.env.NODE_ENV !== 'production';
    if (secret) {
      const sigCheck = alt.verifyStripeWebhookSignature(rawRes.buf, req.headers['stripe-signature'], secret);
      if (!sigCheck.ok) {
        return sendJson(res, 401, { error: sigCheck.error || 'invalid_stripe_signature' }), true;
      }
    } else if (!allowInsecure) {
      return sendJson(res, 401, { error: 'stripe_webhook_secret_not_configured' }), true;
    }
    let evt = null;
    try { evt = JSON.parse(rawRes.buf.toString('utf8') || '{}'); } catch (_) {
      return sendJson(res, 400, { error: 'invalid_json' }), true;
    }
    const evtId = String((evt && evt.id) || '');
    if (evtId) {
      if (SEEN_STRIPE_EVENTS.has(evtId)) {
        return sendJson(res, 200, { received: true, ok: true, duplicate: true, eventId: evtId }), true;
      }
      SEEN_STRIPE_EVENTS.add(evtId);
      if (SEEN_STRIPE_EVENTS.size > 2000) {
        const first = SEEN_STRIPE_EVENTS.values().next().value;
        SEEN_STRIPE_EVENTS.delete(first);
      }
    }
    const evtType = String((evt && evt.type) || '');
    const obj = (evt && evt.data && evt.data.object) || {};
    const meta = (obj && obj.metadata) || {};
    let orderId = String(obj.client_reference_id || meta.orderId || '').trim();
    let order = orderId ? ORDERS.get(orderId) : null;
    if (!order) {
      const sessId = String(obj.id || '').trim();
      const piId = String(obj.payment_intent || obj.id || '').trim();
      for (const cand of ORDERS.values()) {
        if ((sessId && cand.meta && cand.meta.stripeSessionId === sessId)
          || (piId && cand.meta && cand.meta.stripePaymentIntentId === piId)) {
          order = cand;
          orderId = cand.orderId;
          break;
        }
      }
    }
    if (evtType === 'checkout.session.completed' || evtType === 'checkout.session.async_payment_succeeded') {
      if (String(obj.payment_status || '').toLowerCase() !== 'paid') {
        return sendJson(res, 200, { received: true, ok: true, pending: true, payment_status: obj.payment_status || null }), true;
      }
      if (order) {
        const expectedUsd = Number(order.subtotal_fiat || 0);
        const receivedUsd = obj.amount_total != null ? Number(obj.amount_total) / 100 : null;
        if (receivedUsd != null && Number.isFinite(receivedUsd) && expectedUsd > 0 && Math.abs(receivedUsd - expectedUsd) > 0.05) {
          return sendJson(res, 402, { error: 'provider_amount_mismatch', expectedAmountUsd: expectedUsd, receivedAmountUsd: receivedUsd }), true;
        }
        if (obj.currency && String(obj.currency).toUpperCase() !== String(order.currency || 'USD').toUpperCase()) {
          return sendJson(res, 402, { error: 'provider_currency_mismatch', expectedCurrency: String(order.currency || 'USD').toUpperCase() }), true;
        }
        const stripeEmail = String((obj.customer_details && obj.customer_details.email) || obj.customer_email || '').trim().toLowerCase();
        if (stripeEmail && (!order.buyer || !order.buyer.email)) {
          order.buyer = Object.assign({}, order.buyer || {}, { email: stripeEmail });
        }
        order.meta = Object.assign({}, order.meta || {}, {
          stripeSessionId: obj.id || (order.meta && order.meta.stripeSessionId) || null,
          stripePaymentIntentId: obj.payment_intent || null,
          stripeEventId: evtId || null,
        });
        const settled = markOrderPaidFromProvider(order.orderId, {
          provider: 'stripe',
          providerRef: obj.payment_intent || obj.id || evtId,
          confirmations: 1,
          meta: {
            stripeSessionId: obj.id || null,
            stripePaymentIntentId: obj.payment_intent || null,
            stripeEventId: evtId || null,
          },
        });
        return sendJson(res, 200, { received: true, ok: !!settled.ok, orderId: order.orderId, status: settled.status || order.status }), true;
      }
      if (orderId && ctx && typeof ctx.onPortalStripeSettle === 'function') {
        try {
          await ctx.onPortalStripeSettle({ orderId, txRef: 'stripe:' + (obj.id || obj.payment_intent || evtId) });
        } catch (_) {}
        return sendJson(res, 200, { received: true, ok: true, orderId, portal: true }), true;
      }
      return sendJson(res, 200, { received: true, ok: true, unmatched: true }), true;
    }
    if (evtType === 'charge.refunded' || evtType === 'charge.dispute.created') {
      if (order) {
        const revoked = revokeOrderFromProvider(order.orderId, {
          provider: 'stripe',
          providerRef: obj.payment_intent || obj.id || evtId,
          reason: evtType,
        });
        return sendJson(res, 200, { received: true, ok: !!revoked.ok, revoked: true, orderId: order.orderId }), true;
      }
      return sendJson(res, 200, { received: true, ok: true, unmatched: true }), true;
    }
    if ((evtType === 'checkout.session.expired' || evtType === 'checkout.session.async_payment_failed') && order) {
      order.meta = Object.assign({}, order.meta || {}, { stripeStatus: evtType });
      persistOrder(order);
    }
    return sendJson(res, 200, { received: true, ok: true, eventType: evtType }), true;
  }

  // --- /api/order/:orderId/provider-settle — internal webhook bridge (PayPal IPN / NOW IPN)
  const mProviderSettle = url.match(/^\/api\/order\/([a-zA-Z0-9_-]{6,64})\/provider-settle$/);
  if (mProviderSettle && req.method === 'POST') {
    const order = ORDERS.get(mProviderSettle[1]);
    if (!order) return sendJson(res, 404, { error: 'order_not_found' }), true;
    const body = await readBody(req);
    const settleAuth = resolveProviderSettleSecret();
    const providedInternal = String(req.headers['x-internal-settle-secret'] || '');
    const providedFallback = String(req.headers['x-admin-secret'] || '');
    const provided = settleAuth.internalOnly ? providedInternal : (providedInternal || providedFallback);
    const secretOk = timingSafeEqStr(provided, settleAuth.expected);
    if (!secretOk) {
      return sendJson(res, 401, { error: 'unauthorized', honesty: 'provider_settle_requires_verified_backend_secret' }), true;
    }
    if (order.status === 'paid') {
      return sendJson(res, 200, { ok: true, duplicate: true, orderId: order.orderId, status: 'paid' }), true;
    }
    // Validate order state BEFORE capturing irreversible PayPal funds
    if (order.status !== 'pending' && order.status !== 'expired') {
      return sendJson(res, 409, { ok: false, error: 'order_not_capturable', status: order.status }), true;
    }
    const providerName = String((body && body.provider) || '').toLowerCase().slice(0, 32);
    if (!providerName) {
      return sendJson(res, 400, { error: 'provider_required' }), true;
    }
    const meta = Object.assign({}, (body && body.meta) || {});
    if (body && body.invoiceId) meta.invoiceId = String(body.invoiceId).slice(0, 128);
    const npStatus = String((body && (body.paymentStatus || body.nowpaymentsStatus || meta.payment_status || meta.status)) || '').toLowerCase();
    if (providerName === 'nowpayments' && !/^(finished|confirmed|completed)$/.test(npStatus)) {
      try {
        const pios = require('../commerce/payment-innovation-os');
        if (npStatus) pios.applyNowPaymentsStatus(order, npStatus);
        persistOrder(order);
      } catch (_) { /* status note is optional */ }
      return sendJson(res, 202, {
        ok: false,
        pending: true,
        error: npStatus && /partial|underpaid|partially_paid/.test(npStatus) ? 'partial_payment' : 'payment_not_confirmed',
        nowpaymentsStatus: npStatus || null,
        honesty: 'NOWPayments fulfillment waits for a finished or confirmed IPN. The order stays pending.',
        orderId: order.orderId,
        status: order.status,
      }), true;
    }
    const btcRail = providerName === 'btc' || providerName === 'bitcoin';
    const hasAmount = body && body.amountUsd != null && String(body.amountUsd).trim() !== '';
    if (!btcRail) {
      const expectedAmount = Number(order.subtotal_fiat || 0);
      const amountUsd = Number(body && body.amountUsd);
      if (!hasAmount || !Number.isFinite(amountUsd) || Math.abs(amountUsd - expectedAmount) > 0.05) {
        return sendJson(res, 402, {
          error: hasAmount ? 'provider_amount_mismatch' : 'provider_amount_required',
          expectedAmountUsd: expectedAmount,
          receivedAmountUsd: Number.isFinite(amountUsd) ? amountUsd : null,
        }), true;
      }
      if (body && body.currency) {
        const want = String(order.currency || 'USD').toUpperCase();
        if (String(body.currency).toUpperCase() !== want) {
          return sendJson(res, 402, { error: 'provider_currency_mismatch', expectedCurrency: want }), true;
        }
      }
    }
    const settled = markOrderPaidFromProvider(order.orderId, {
      provider: (body && body.provider) || 'alt-rail',
      providerRef: (body && (body.providerRef || body.txid || body.paymentId || body.paypalOrderId)) || null,
      confirmations: (body && body.confirmations) || 1,
      meta,
    });
    return sendJson(res, settled.ok ? 200 : 409, settled), true;
  }

  // --- /api/order/:orderId/provider-revoke — refund/chargeback bridge
  const mProviderRevoke = url.match(/^\/api\/order\/([a-zA-Z0-9_-]{6,64})\/provider-revoke$/);
  if (mProviderRevoke && req.method === 'POST') {
    const order = ORDERS.get(mProviderRevoke[1]);
    if (!order) return sendJson(res, 404, { error: 'order_not_found' }), true;
    const body = await readBody(req);
    const settleAuth = resolveProviderSettleSecret();
    const providedInternal = String(req.headers['x-internal-settle-secret'] || '');
    const providedFallback = String(req.headers['x-admin-secret'] || '');
    const provided = settleAuth.internalOnly ? providedInternal : (providedInternal || providedFallback);
    if (!timingSafeEqStr(provided, settleAuth.expected)) {
      return sendJson(res, 401, { error: 'unauthorized' }), true;
    }
    const revoked = revokeOrderFromProvider(order.orderId, {
      provider: (body && body.provider) || 'alt-rail',
      providerRef: (body && (body.providerRef || body.paymentId || body.paypalOrderId)) || null,
      reason: (body && body.reason) || 'provider_refund',
      claimReason: (body && (body.claimReason || body.refundReason)) || null,
    });
    return sendJson(res, revoked.ok ? 200 : 409, revoked), true;
  }

  // --- /api/order/:orderId/status -----------------------------------------
  const mStatus = url.match(/^\/api\/order\/([a-zA-Z0-9_-]{6,64})\/status$/);
  if (mStatus && req.method === 'GET') {
    const order = ORDERS.get(mStatus[1]);
    if (!order) return sendJson(res, 404, { error: 'order_not_found' }), true;
    const slim = {
      orderId: order.orderId,
      status: order.status,
      service: { id: order.serviceId, name: order.serviceName },
      amount_sats: order.amount_sats,
      amount_btc: order.amount_btc,
      currency: order.currency,
      subtotal_fiat: order.subtotal_fiat,
      receive_address: order.receive_address,
      expires_at: order.expires_at,
      paid_at: order.paid_at,
      txids: order.txids || [],
      paid_via: order.paid_via || null,
      confs_required: Number(order.confs_required != null ? order.confs_required : requiredConfsForUsd(order.subtotal_fiat || 0)),
      confirmations: Number(order.confirmations || 0),
      provider_refs: paymentProviderRefs(order),
      email_recovery: {
        status: order.email_recovery && order.email_recovery.status ? order.email_recovery.status : null,
        reason: order.email_recovery && order.email_recovery.reason ? order.email_recovery.reason : null,
        sent: !!(order.email_recovery && order.email_recovery.sent === true),
        attempts: order.email_recovery && order.email_recovery.attempts ? order.email_recovery.attempts : 0,
        requiredEnv: ['RESEND_API_KEY', 'BREVO_API_KEY', 'SENDINBLUE_API_KEY', 'MAILERSEND_API_KEY', 'SMTP_HOST', 'SMTP_USER', 'SMTP_PASS'],
      },
      invoice: require('../commerce/invoice-attribution').publicView(order),
      payment_exception: latestPaymentExceptionForOrder(order.orderId),
      tx_seen: !!(order.tx_seen || (order.txids && order.txids.length)),
      entitlement_id: order.entitlement_id || null,
      academy_grant: order.status === 'paid' && order.academyGrant ? {
        tier: order.academyGrant.tier,
        accessToken: order.academyGrant.accessToken,
        academyUrl: '/academy?academy_token=' + encodeURIComponent(order.academyGrant.accessToken || ''),
      } : null,
      referral_code: order.status === 'paid' ? (order.referralCode || null) : null,
      referral_url: order.status === 'paid' && order.referralCode ? ('/?ref=' + order.referralCode) : null,
      bip21: order.bip21,
      checkout_url: order.checkout_url,
    };
    try {
      const pios = require('../commerce/payment-innovation-os');
      Object.assign(slim, pios.enrichOrderStatus(order));
    } catch (_) { /* status enrichment best-effort */ }
    try {
      const mpc = require('../commerce/money-pack-continuum');
      Object.assign(slim, mpc.enrichOrderStatus(order));
    } catch (_) { /* pack continuum best-effort */ }
    return sendJson(res, 200, slim), true;
  }

  // ─── C6: signed receipt — JSON + HTML, verifiable offline ─────────────
  // /api/order/:id/receipt.json  → canonical receipt with Ed25519 signature
  // /checkout/:id/receipt        → printable HTML receipt
  // Uses the same Ed25519 site signing key (sign(...) helper above).
  const mReceiptJson = url.match(/^\/api\/order\/([a-zA-Z0-9_-]{6,64})\/receipt\.json$/);
  if (mReceiptJson && req.method === 'GET') {
    const order = ORDERS.get(mReceiptJson[1]);
    if (!order) return sendJson(res, 404, { error: 'order_not_found' }), true;
    if (order.status !== 'paid') return sendJson(res, 409, { error: 'order_not_paid', status: order.status }), true;
    const canonical = {
      type: 'unicorn-receipt-v1',
      orderId: order.orderId,
      service: { id: order.serviceId, name: order.serviceName },
      amount: { sats: order.amount_sats, btc: order.amount_btc, fiat: order.subtotal_fiat, currency: order.currency },
      buyer: order.buyer,
      paid_at: order.paid_at,
      paid_via: order.paid_via || 'btc',
      txids: order.txids || [],
      provider_refs: paymentProviderRefs(order),
      entitlement_id: order.entitlement_id || null,
      issuer: { did: `did:web:${OWNER_DOMAIN.replace(/^https?:\/\//, '')}`, name: OWNER_NAME, btcAddress: order.receive_address },
    };
    const sig = sign(canonical);
    res.setHeader('Cache-Control', 'private, max-age=31536000, immutable');
    return sendJson(res, 200, {
      ...canonical,
      signature: sig ? { alg: 'ed25519', sig, encoding: 'base64' } : null,
      verifyHint: 'sha256(canonical_json) signed with site Ed25519 key — fetch /.well-known/keys.json or /api/v50/keys.json for public key.',
    }), true;
  }
  const mReceiptHtml = url.match(/^\/checkout\/([a-zA-Z0-9_-]{6,64})\/receipt$/);
  if (mReceiptHtml && req.method === 'GET') {
    const order = ORDERS.get(mReceiptHtml[1]);
    if (!order) { res.writeHead(404, { 'Content-Type': 'text/plain' }); res.end('Order not found'); return true; }
    if (order.status !== 'paid') { res.writeHead(409, { 'Content-Type': 'text/plain' }); res.end('Order not paid yet'); return true; }
    let rf = null;
    try {
      const pcos = require('../commerce/perfection-continuum-os');
      rf = pcos.htmlReceiptFields(order, escapeHtml);
    } catch (_) { rf = null; }
    const amountDd = rf
      ? rf.amountDd
      : `${escapeHtml(String(order.amount_btc))} BTC ≈ ${escapeHtml(String(order.subtotal_fiat))} ${escapeHtml(order.currency)}`;
    const viaBlock = rf
      ? `${rf.paidViaDt}${rf.paidViaDd}`
      : `<dt>Paid via</dt><dd>${escapeHtml(String(order.paid_via || 'btc'))}</dd>`;
    const proofBlock = rf
      ? `${rf.proofDt}${rf.proofDd}`
      : `<dt>TXIDs</dt><dd>${(order.txids || []).map(t => `<code>${escapeHtml(t)}</code>`).join('<br>') || '—'}</dd>`;
    const html = `<!doctype html><html><head><meta charset="utf-8"><title>Receipt — ${escapeHtml(order.orderId)}</title>
<style>body{font-family:-apple-system,system-ui,sans-serif;max-width:640px;margin:2em auto;padding:0 1em;color:#222}h1{border-bottom:2px solid #000}dt{font-weight:600;margin-top:.6em}dd{margin:0 0 .4em 0}.sig{font-family:monospace;font-size:.75em;word-break:break-all;background:#f4f4f4;padding:.6em;border-radius:6px}@media print{body{margin:0}}</style></head>
<body><h1>🦄 Unicorn — Receipt</h1>
<dl>
<dt>Order ID</dt><dd>${escapeHtml(order.orderId)}</dd>
<dt>Service</dt><dd>${escapeHtml(order.serviceName)} (${escapeHtml(order.serviceId)})</dd>
<dt>Amount</dt><dd>${amountDd}</dd>
${viaBlock}
<dt>Paid at</dt><dd>${escapeHtml(order.paid_at || '')}</dd>
${proofBlock}
<dt>Entitlement</dt><dd><code>${escapeHtml(order.entitlement_id || '—')}</code></dd>
<dt>Issuer</dt><dd>${escapeHtml(OWNER_NAME)} · did:web:${escapeHtml(OWNER_DOMAIN.replace(/^https?:\/\//, ''))}</dd>
</dl>
<details><summary>🔐 Cryptographic signature (Ed25519)</summary>
<p class="sig" id="sig-data">—</p>
<p><a href="/checkout/${escapeHtml(order.orderId)}/receipt" target="_blank" rel="noopener">Open HTML receipt</a> · <a href="/docs#keys" target="_blank" rel="noopener">Public key</a></p></details>
<script>fetch('/api/order/${escapeHtml(order.orderId)}/receipt.json').then(r=>r.json()).then(d=>{document.getElementById('sig-data').textContent=JSON.stringify(d.signature,null,2)}).catch(()=>{var el=document.getElementById('sig-data');if(el){el.textContent='Signature unavailable — refresh or download the signed JSON below.';}});</script>
</body></html>`;
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'private, max-age=300', 'X-Unicorn-Receipt': '1' });
    res.end(html);
    return true;
  }

  const mEnt = url.match(/^\/api\/entitlements\/([a-zA-Z0-9_-]{8,128})$/);
  if (mEnt && req.method === 'GET') {
    const token = mEnt[1];
    let found = null;
    for (const o of ORDERS.values()) {
      if (o.access_token === token && o.status === 'paid') { found = o; break; }
    }
    if (!found) return sendJson(res, 404, { valid: false, reason: 'not_found_or_unpaid' }), true;
    let via = found.paid_via || 'btc';
    let viaLbl = null;
    try {
      const pcos = require('../commerce/perfection-continuum-os');
      via = pcos.normalizeVia(found.paid_via) || 'btc';
      viaLbl = pcos.viaLabel(via);
    } catch (_) { /* optional */ }
    return sendJson(res, 200, {
      valid: true,
      orderId: found.orderId,
      service: { id: found.serviceId, name: found.serviceName },
      buyer: found.buyer,
      granted_at: found.paid_at,
      entitlement_id: found.entitlement_id,
      valid_until: found.valid_until || null,
      preorder: !!found.preorder,
      paid_via: via,
      paid_via_label: viaLbl,
      txid: (found.txids || [])[0] || null,
      signature: found.signature,
      issuer: { did: `did:web:${OWNER_DOMAIN.replace(/^https?:\/\//, '')}`, name: OWNER_NAME },
      // Discoverability — wallet-importable W3C VC + Apple Wallet/Google Wallet pass.
      add_to_wallet_url: `${OWNER_DOMAIN}/api/entitlements/${token}/wallet.json`,
    }), true;
  }

  // --- /api/entitlements/:token/wallet.json — W3C VC download ("Add to wallet") --
  // Returns a Verifiable Credential (JSON-LD) with Content-Disposition: attachment
  // so any wallet that supports VC import (or even the OS download dialog) can
  // store the proof-of-purchase off-server. Includes Ed25519 proof from the order.
  const mWallet = url.match(/^\/api\/entitlements\/([a-zA-Z0-9_-]{8,128})\/wallet\.json$/);
  if (mWallet && req.method === 'GET') {
    const token = mWallet[1];
    let found = null;
    for (const o of ORDERS.values()) {
      if (o.access_token === token && o.status === 'paid') { found = o; break; }
    }
    if (!found) { res.writeHead(404, { 'Content-Type': 'application/json' }); res.end(JSON.stringify({ error: 'not_found_or_unpaid' })); return true; }
    const issuerDid = `did:web:${OWNER_DOMAIN.replace(/^https?:\/\//, '')}`;
    const txid = (found.txids || [])[0] || null;
    let walletPatch = {};
    try {
      const pcos = require('../commerce/perfection-continuum-os');
      walletPatch = pcos.walletSubjectPatch(found) || {};
    } catch (_) { walletPatch = {}; }
    const vc = {
      '@context': ['https://www.w3.org/2018/credentials/v1'],
      type: ['VerifiableCredential', 'ProofOfPurchaseCredential'],
      id: `urn:zeusai:entitlement:${found.entitlement_id}`,
      issuer: { id: issuerDid, name: OWNER_NAME },
      issuanceDate: found.paid_at || new Date().toISOString(),
      expirationDate: found.valid_until || undefined,
      credentialSubject: {
        id: `urn:zeusai:order:${found.orderId}`,
        accessToken: token,
        service: { id: found.serviceId, name: found.serviceName },
        preorder: !!found.preorder,
        amount_sats: found.amount_sats,
        amount_btc: found.amount_btc,
        currency: found.currency,
        subtotal_fiat: found.subtotal_fiat,
        paidVia: walletPatch.paidVia || found.paid_via || 'btc',
        paidViaLabel: walletPatch.paidViaLabel || null,
        bitcoinTxId: walletPatch.bitcoinTxId !== undefined ? walletPatch.bitcoinTxId : txid,
        providerRef: walletPatch.providerRef || null,
        proofUrl: proofUrlForOrder(found, walletPatch.bitcoinTxId || txid),
        receiveAddress: walletPatch.receiveAddress !== undefined ? walletPatch.receiveAddress : found.receive_address,
      },
      proof: {
        type: 'Ed25519Signature2020',
        created: found.created_at,
        proofPurpose: 'assertionMethod',
        verificationMethod: `${issuerDid}#owner-ed25519`,
        proofValue: found.signature,
      },
    };
    if (!vc.expirationDate) delete vc.expirationDate;
    const filename = `zeusai-entitlement-${found.entitlement_id}.json`;
    res.writeHead(200, {
      'Content-Type': 'application/ld+json; charset=utf-8',
      'Content-Disposition': `attachment; filename="${filename}"`,
      'Cache-Control': 'no-store',
    });
    res.end(JSON.stringify(vc, null, 2));
    return true;
  }

  // --- /api/commerce/price -------------------------------------------------
  if (url === '/api/commerce/price' && req.method === 'GET') {
    const p = await getBtcPrice();
    return sendJson(res, 200, {
      btc_usd: p.usd, btc_eur: p.eur, source: p.source,
      fetched_at: new Date(p.fetchedAt).toISOString(),
      fresh_seconds: Math.round((Date.now() - p.fetchedAt) / 1000),
    }, { 'Cache-Control': 'public, max-age=60' }), true;
  }

  // --- /api/admin/owner-revenue --------------------------------------------
  // Live owner-wallet revenue dashboard data: queries mempool.space directly
  // for confirmed balance + last 50 transactions to bc1q4f… and merges with
  // local order ledger so the dashboard tab can show "received vs invoiced".
  // Public-readable (the address is published on the trust page anyway) but
  // contains no buyer PII — only on-chain data + service ids from local orders.
  if (url === '/api/admin/owner-revenue' && req.method === 'GET') {
    let chain = null;
    let txs = [];
    try {
      const statsRes = await httpJson(`${MEMPOOL_BASE}/address/${OWNER_BTC}`, 6000).catch(() => null);
      const stats = (statsRes && statsRes.ok && statsRes.data) ? statsRes.data : statsRes;
      if (stats && stats.chain_stats) {
        chain = {
          confirmed_received_sats: Number(stats.chain_stats.funded_txo_sum || 0),
          confirmed_spent_sats:    Number(stats.chain_stats.spent_txo_sum  || 0),
          confirmed_balance_sats:  Number(stats.chain_stats.funded_txo_sum || 0) - Number(stats.chain_stats.spent_txo_sum || 0),
          tx_count:                Number(stats.chain_stats.tx_count      || 0),
          mempool_received_sats:   Number((stats.mempool_stats || {}).funded_txo_sum || 0),
        };
      }
      const listRes = await httpJson(`${MEMPOOL_BASE}/address/${OWNER_BTC}/txs`, 8000).catch(() => null);
      const list = (listRes && listRes.ok && Array.isArray(listRes.data)) ? listRes.data : (Array.isArray(listRes) ? listRes : null);
      if (Array.isArray(list)) {
        txs = list.slice(0, 50).map((tx) => {
          let inSats = 0;
          for (const v of (tx.vout || [])) { if (v && v.scriptpubkey_address === OWNER_BTC) inSats += Number(v.value || 0); }
          // Cross-reference with local order ledger to attribute sales by service.
          let attribution = null;
          for (const o of ORDERS.values()) {
            if (o.txids && o.txids.includes(tx.txid)) {
              attribution = { orderId: o.orderId, serviceId: o.serviceId, serviceName: o.serviceName, preorder: !!o.preorder };
              break;
            }
          }
          return {
            txid: tx.txid,
            confirmed: !!(tx.status && tx.status.confirmed),
            block_height: (tx.status && tx.status.block_height) || null,
            block_time: (tx.status && tx.status.block_time) || null,
            received_sats: inSats,
            attribution,
            proof_url: `https://mempool.space/tx/${tx.txid}`,
          };
        });
      }
    } catch (_) { /* mempool.space outage — return what we have */ }
    // Local ledger summary (always available even if mempool.space is unreachable).
    const orders = Array.from(ORDERS.values());
    const paidOrders = orders.filter((o) => o.status === 'paid');
    const paidBtcOrders = paidOrders.filter((o) => !o.paid_via || o.paid_via === 'btc' || o.paid_via === 'bitcoin');
    const ledger = {
      total_orders:    orders.length,
      paid_orders:     paidOrders.length,
      pending_orders:  orders.filter((o) => o.status === 'pending').length,
      preorders_paid:  paidOrders.filter((o) => o.preorder).length,
      paid_sats:       paidBtcOrders.reduce((s, o) => s + (o.paid_sats_observed || o.amount_sats || 0), 0),
      paid_usd_total:  Number(paidOrders.reduce((s, o) => s + Number(o.subtotal_fiat || 0), 0).toFixed(2)),
    };
    return sendJson(res, 200, {
      receive_address: OWNER_BTC,
      owner: OWNER_NAME,
      mempool_base: MEMPOOL_BASE,
      chain,
      ledger,
      transactions: txs,
      generated_at: new Date().toISOString(),
    }, { 'Cache-Control': 'no-store' }), true;
  }

  // --- /api/commerce/recent-sales ------------------------------------------
  // Public, anonymized list of paid orders for the home-page revenue ticker.
  // Each entry includes a mempool.space tx proof URL so buyers can verify
  // settlement on-chain. No buyer email or PII is exposed.
  if (url === '/api/commerce/recent-sales' && req.method === 'GET') {
    const qs = (req.url.split('?')[1] || '');
    const lm = qs.match(/limit=(\d+)/);
    const limit = Math.max(1, Math.min(50, lm ? +lm[1] : 10));
    const paid = [];
    for (const o of ORDERS.values()) {
      if (o.status !== 'paid') continue;
      const txid = (o.txids || [])[0] || null;
      paid.push({
        orderId: o.orderId,
        service: { id: o.serviceId, name: o.serviceName },
        paid_at: o.paid_at,
        paid_via: o.paid_via || 'btc',
        amount_btc: o.amount_btc,
        amount_sats: o.amount_sats,
        currency: o.currency,
        subtotal_fiat: o.subtotal_fiat,
        txid,
        provider_refs: paymentProviderRefs(o),
        proof_url: proofUrlForOrder(o, txid),
      });
    }
    paid.sort((a, b) => String(b.paid_at || '').localeCompare(String(a.paid_at || '')));
    return sendJson(res, 200, {
      receive_address: OWNER_BTC,
      total_paid: paid.length,
      sales: paid.slice(0, limit),
    }, { 'Cache-Control': 'public, max-age=15' }), true;
  }

  // --- /api/catalog/diff?since_hours=168 -----------------------------------
  // Returns catalog item ids first observed in the last N hours so the UI
  // can surface a "🆕 New this week" section. The watcher updates first-seen
  // timestamps every time a snapshot or master catalog is fetched (see
  // `commerce.recordCatalogItems`). Default window: 7 days.
  if (url === '/api/catalog/diff' && req.method === 'GET') {
    const params = (req.url.split('?')[1] || '');
    const m = params.match(/since_hours=(\d+)/);
    const sinceHours = Math.max(1, Math.min(24 * 30, m ? +m[1] : 168));
    const cutoff = Date.now() - sinceHours * 3600 * 1000;
    const newIds = [];
    for (const [id, ts] of CATALOG_SEEN) {
      if (ts >= cutoff) newIds.push({ id, firstSeenAt: new Date(ts).toISOString() });
    }
    newIds.sort((a, b) => String(b.firstSeenAt).localeCompare(String(a.firstSeenAt)));
    return sendJson(res, 200, {
      sinceHours,
      cutoff: new Date(cutoff).toISOString(),
      total_known: CATALOG_SEEN.size,
      newCount: newIds.length,
      items: newIds,
    }, { 'Cache-Control': 'public, max-age=60' }), true;
  }

  // --- /api/commerce/health -----------------------------------------------
  if (url === '/api/commerce/health' && req.method === 'GET') {
    const pending = Array.from(ORDERS.values()).filter((o) => o.status === 'pending').length;
    const paid = Array.from(ORDERS.values()).filter((o) => o.status === 'paid').length;
    let buyImmortal = null;
    try { buyImmortal = require('../commerce/buy-immortal').getStatus(); } catch (_) { buyImmortal = { ok: false }; }
    return sendJson(res, 200, {
      status: WATCH_STATE.lastScanOk ? 'ok' : 'degraded',
      receive_address: OWNER_BTC,
      watch: WATCH_STATE,
      watch_interval_ms: WATCH_MS,
      orders: { total: ORDERS.size, pending, paid },
      mempool_base: MEMPOOL_BASE,
      order_ttl_min: ORDER_TTL_MS / 60000,
      min_confirmations: MIN_CONFS,
      buyImmortal,
    }), true;
  }

  // --- /api/commerce/integrity (ESOS money-path verifier) -----------------
  // Reads orders.jsonl + entitlements.jsonl from the commerce data dir and
  // validates entitlement signatures + invariants. No buyer PII in the body.
  if (url === '/api/commerce/integrity' && req.method === 'GET') {
    let result;
    try {
      const integrity = require('./commerce-integrity');
      result = integrity.verify({ dataDir: DATA_DIR });
    } catch (e) {
      return sendJson(res, 500, { ok: false, protocol: 'ESOS/1.0', error: 'integrity_verifier_unavailable' }), true;
    }
    _metricInc(result && result.ok ? 'integrity_ok' : 'integrity_fail');
    return sendJson(res, 200, result, { 'Cache-Control': 'no-store' }), true;
  }

  // --- /api/commerce/metrics (public-safe real counters) ------------------
  if (url === '/api/commerce/metrics' && req.method === 'GET') {
    const snap = _metrics ? _metrics.json() : { ok: false, protocol: 'ESOS/1.0', error: 'metrics_unavailable' };
    return sendJson(res, 200, snap, { 'Cache-Control': 'no-store' }), true;
  }

  // --- /metrics/commerce (Prometheus text exposition, optional) -----------
  if (url === '/metrics/commerce' && req.method === 'GET') {
    const text = _metrics ? _metrics.promText() : '';
    res.writeHead(200, { 'Content-Type': 'text/plain; version=0.0.4; charset=utf-8', 'Cache-Control': 'no-store' });
    res.end(text);
    return true;
  }

  // --- /api/commerce/funnel (public conversion counters) ------------------
  if (url === '/api/commerce/funnel' && req.method === 'GET') {
    return sendJson(res, 200, {
      ok: true,
      create: _commerceFunnel.create,
      open: _commerceFunnel.open,
      paid: _commerceFunnel.paid,
      ts: new Date().toISOString(),
    }, { 'Cache-Control': 'no-store' }), true;
  }

  // --- /api/commerce/reconcile (admin-triggered manual scan) --------------
  if (url === '/api/commerce/reconcile' && req.method === 'POST') {
    if (ADMIN_SECRET) {
      const sig = String(req.headers['x-commerce-auth'] || '');
      const body = await readBody(req);
      const expected = crypto.createHmac('sha256', ADMIN_SECRET).update(JSON.stringify(body || {})).digest('hex');
      if (!timingSafeEqHex(sig, expected)) return sendJson(res, 401, { error: 'unauthorized' }), true;
    }
    const out = await scanIncoming();
    return sendJson(res, 200, { ok: true, ...out, watch: WATCH_STATE }), true;
  }

  return false;
}

// ── Sovereign abandoned-checkout recovery (always-on, site process) ─────────
// Portal recovery agent only sees SQLite awaiting_payment. Primary money path
// is sovereign pending in ORDERS — recover those here with email + Telegram.
const _sovRecoverySent = new Map(); // orderId → ts
const SOV_RECOVERY_STUCK_MS = Math.max(5 * 60 * 1000, Number(process.env.SOVEREIGN_RECOVERY_STUCK_MS || 30 * 60 * 1000));
const SOV_RECOVERY_COOLDOWN_MS = 24 * 3600 * 1000;
const SOV_RECOVERY_INTERVAL_MS = Math.max(60 * 1000, Number(process.env.SOVEREIGN_RECOVERY_INTERVAL_MS || 15 * 60 * 1000));

function countedMailDelivery(result) {
  if (!result || result.ok !== true) return false;
  const channel = String(result.provider || result.channel || '');
  return /resend|brevo|mailersend|smtp/i.test(channel);
}

async function recoverStuckPending(opts) {
  const now = Date.now();
  const stuckAfter = Math.max(60 * 1000, Number((opts && opts.stuckAfterMs) || SOV_RECOVERY_STUCK_MS));
  const dryRun = !!(opts && opts.dryRun);
  const stuck = [];
  const sent = [];
  const skipped = [];
  for (const o of ORDERS.values()) {
    if (!o || o.status !== 'pending') continue;
    if (o.expires_at_ms && now >= o.expires_at_ms) continue;
    const created = Date.parse(o.created_at || '') || (o.expires_at_ms ? o.expires_at_ms - ORDER_TTL_MS : 0);
    const ageMs = now - created;
    if (!(ageMs >= stuckAfter)) continue;
    stuck.push(o);
  }
  let mailer = null;
  try { mailer = require('../commerce/transactional-email'); } catch (_) {}
  const mailReady = !!(mailer && typeof mailer.isConfigured === 'function' && mailer.isConfigured());
  const requiredEnv = ['RESEND_API_KEY', 'BREVO_API_KEY', 'SENDINBLUE_API_KEY', 'MAILERSEND_API_KEY', 'SMTP_HOST', 'SMTP_USER', 'SMTP_PASS'];
  const notifyOwner = !(opts && opts.notifyOwner === false);
  for (const o of stuck) {
    const rec = o.email_recovery && typeof o.email_recovery === 'object' ? o.email_recovery : {};
    const emailSentAt = Date.parse(rec.lastSentAt || '') || 0;
    const telegramAt = Date.parse(rec.lastTelegramAt || '') || 0;
    if (emailSentAt && now - emailSentAt < SOV_RECOVERY_COOLDOWN_MS) {
      skipped.push({ orderId: o.orderId, reason: 'email_cooldown' });
      continue;
    }
    if (dryRun) { skipped.push({ orderId: o.orderId, reason: 'dry_run' }); continue; }
    const buyerEmail = String((o.buyer && o.buyer.email) || '').trim().toLowerCase();
    let emailed = false;
    let emailReason = null;
    let emailStatus = 'NOT CONFIGURED';
    let triedSend = false;
    if (!EMAIL_RE.test(buyerEmail)) {
      emailReason = 'no_buyer_email';
      emailStatus = 'FAILED';
    } else if (!mailReady) {
      emailReason = 'email_unconfigured';
      emailStatus = 'NOT CONFIGURED';
    } else {
      triedSend = true;
      try {
        let r = null;
        if (typeof mailer.sendTransactional === 'function') {
          r = await mailer.sendTransactional({
            to: buyerEmail,
            template: 'payment_pending',
            data: {
              orderId: o.orderId,
              checkout_url: o.checkout_url,
              amount_btc: o.amount_btc,
              btcAmount: o.amount_btc,
              btcAddress: o.receive_address || OWNER_BTC,
              serviceName: o.serviceName,
              priceUSD: o.subtotal_fiat,
            },
          });
        } else if (typeof mailer.sendRaw === 'function') {
          const addr = o.receive_address || OWNER_BTC;
          r = await mailer.sendRaw({
            to: buyerEmail,
            subject: `Your ZeusAI order ${o.orderId} — payment still pending`,
            text: `Your order ${o.orderId} (${o.serviceName}) for $${o.subtotal_fiat} (≈ ${o.amount_btc} BTC) is still awaiting payment.\n\nSend exactly ${o.amount_btc} BTC to ${addr}.\n\nPay here: ${o.checkout_url}\n\n— ZeusAI`,
          });
        }
        emailed = countedMailDelivery(r);
        if (emailed) {
          emailStatus = 'OPERATIONAL';
          emailReason = null;
        } else if (!mailer.isConfigured()) {
          emailStatus = 'NOT CONFIGURED';
          emailReason = 'email_unconfigured';
        } else {
          emailStatus = 'FAILED';
          emailReason = (r && (r.reason || r.error || r.skipped)) || 'send_failed';
        }
      } catch (sendErr) {
        emailed = false;
        emailStatus = 'FAILED';
        emailReason = String(sendErr && sendErr.message || 'send_failed').slice(0, 80);
      }
    }
    let telegramed = false;
    if (notifyOwner && !emailed && !(telegramAt && now - telegramAt < SOV_RECOVERY_COOLDOWN_MS)) {
      try {
        const zac = require('../../backend/modules/zacAlertChannel');
        if (zac && typeof zac.sendTelegram === 'function') {
          const tg = await Promise.resolve(zac.sendTelegram([
            '🛒 *Sovereign checkout recovery*',
            `Order \`${o.orderId}\` still pending (${Math.floor(ageMsOf(o, now) / 60000)}m).`,
            o.serviceId ? `Service: ${o.serviceId}` : null,
            o.subtotal_fiat != null ? `Amount: $${o.subtotal_fiat}` : null,
            o.checkout_url ? `Pay: ${o.checkout_url}` : null,
            buyerEmail ? `Buyer: ${buyerEmail}` : 'No buyer email on invoice',
            emailReason ? `Email: ${emailReason}` : null,
          ].filter(Boolean).join('\n')));
          telegramed = !!(tg && tg.ok !== false && tg.skipped !== 'no-config');
        }
      } catch (_) { /* optional */ }
    }
    o.email_recovery = {
      status: emailStatus,
      reason: emailReason,
      sent: emailed === true,
      attempts: Number(rec.attempts || 0) + (triedSend ? 1 : 0),
      lastAttemptAt: triedSend || !rec.lastAttemptAt ? new Date().toISOString() : rec.lastAttemptAt,
      lastSentAt: emailed ? new Date().toISOString() : (rec.lastSentAt || null),
      lastTelegramAt: telegramed ? new Date().toISOString() : (rec.lastTelegramAt || null),
      requiredEnv,
    };
    const changed = rec.status !== emailStatus || rec.reason !== emailReason || rec.sent !== (emailed === true) || triedSend || telegramed;
    if (changed) persistOrder(o);
    if (emailed) _sovRecoverySent.set(o.orderId, now);
    if (emailed || telegramed) {
      sent.push({ orderId: o.orderId, emailed, telegramed, emailReason, status: emailStatus });
    } else {
      skipped.push({ orderId: o.orderId, reason: emailReason || 'no_channel', status: emailStatus });
    }
  }
  let packRetry = null;
  try {
    const mpc = require('../commerce/money-pack-continuum');
    packRetry = mpc.recoverPaidUndelivered(ORDERS, _fireDelivery, { minAgeMs: 2 * 60 * 1000 });
  } catch (_) { /* continuum best-effort */ }
  return { ok: true, stuck: stuck.length, sent: sent.length, skipped: skipped.length, sentList: sent, skippedList: skipped, packRetry, mailStatus: mailReady ? 'OPERATIONAL' : 'NOT CONFIGURED', requiredEnv };
}

function ageMsOf(o, now) {
  const created = Date.parse(o.created_at || '') || 0;
  return Math.max(0, (now || Date.now()) - created);
}

// ── Boot ────────────────────────────────────────────────────────────────────
loadState();
loadPaymentExceptions();
loadCatalogSeen();
// Initial non-blocking price warm-up + first scan
setTimeout(() => {
  getBtcPrice().catch((e) => {
    _metricInc('btc_price_fetch_error');
    console.error('[commerce] initial BTC price fetch error:', e instanceof Error ? e.message : String(e));
  });
  scanIncoming().catch((e) => console.warn('[commerce] initial scan error:', e instanceof Error ? e.message : String(e)));
}, 3000);
// Recurring watcher
setInterval(() => { scanIncoming().catch((e) => console.warn('[commerce] scan error:', e.message)); }, WATCH_MS).unref();
// Price refresh independent of watcher
setInterval(() => {
  getBtcPrice().catch((e) => {
    _metricInc('btc_price_fetch_error');
    console.error('[commerce] BTC price refresh error:', e instanceof Error ? e.message : String(e));
  });
}, 5 * 60 * 1000).unref();
// Abandoned sovereign invoice recovery. Unit tests call recoverStuckPending directly.
if (process.env.NODE_ENV !== 'test') {
  setTimeout(() => {
    Promise.resolve(recoverStuckPending({ dryRun: false }))
      .catch((e) => console.warn('[commerce] recovery boot:', e && e.message));
  }, 45 * 1000);
  setInterval(() => {
    Promise.resolve(recoverStuckPending({ dryRun: false }))
      .catch((e) => console.warn('[commerce] recovery tick:', e && e.message));
  }, SOV_RECOVERY_INTERVAL_MS).unref();
}

console.log('[commerce] ready · addr=' + OWNER_BTC + ' · data=' + DATA_DIR + ' · watch=' + WATCH_MS + 'ms · min_confs=' + MIN_CONFS + ' · recovery=' + SOV_RECOVERY_INTERVAL_MS + 'ms');

module.exports = { handle, scanIncoming, getBtcPrice, createOrder, reportQuoteReady, getOrder: (id) => ORDERS.get(String(id || '')) || null, ORDERS, AMT_INDEX, PAYMENT_EXCEPTIONS, WATCH_STATE, recordCatalogItems, setDeliveryHook, _fireDelivery, checkoutHtml, renderCheckoutPage: checkoutHtml, sign, verify, verifyEntitlement, recoverStuckPending, markOrderPaidFromProvider, revokeOrderFromProvider };
