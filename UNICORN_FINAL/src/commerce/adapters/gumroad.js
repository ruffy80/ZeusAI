'use strict';

/**
 * adapters/gumroad.js — PLATFORM-INTAKE/1.0 (WP-149)
 *
 * Gumroad sale-ping intake. The ping is a TRIGGER, never a source of
 * truth: every money fact (price, buyer email, product, refund state)
 * is read back from the Gumroad API sale record with the configured
 * access token before anything is delivered. If the ping-signing
 * secret is configured (GUMROAD_PING_SECRET, an HMAC-SHA256 hex of
 * the raw body in the `x-gumroad-signature` header — set only when a
 * signing proxy is in front of the ping URL), it is verified first.
 *
 * Config (owner one-time setup):
 *   GUMROAD_ACCESS_TOKEN  — Gumroad API access token (Settings →
 *                           Advanced → Applications). Without it the
 *                           adapter is NOT ARMED and fails closed.
 *   GUMROAD_PRODUCT_MAP   — optional JSON { product_permalink: sku }
 *                           merged over the built-in defaults.
 *
 * Events: resource_name 'sale' → settle + deliver; 'refund',
 * 'dispute', 'cancellation' → revoke (pattern: fulfil-orders).
 */

const crypto = require('crypto');

const PLATFORM = 'gumroad';
const API_BASE = process.env.GUMROAD_API_BASE || 'https://api.gumroad.com';

const DEFAULT_PRODUCT_MAP = {
  // getzeusai.gumroad.com/l/ai-fix-pack — the $19 Fix Pack draft
  // created 2026-12-31. The $49 audit permalink joins via
  // GUMROAD_PRODUCT_MAP when the product is published.
  'ai-fix-pack': 'instant-ai-fix-pack',
};

function accessToken() { return String(process.env.GUMROAD_ACCESS_TOKEN || '').trim(); }
function pingSecret() { return String(process.env.GUMROAD_PING_SECRET || '').trim(); }
function isConfigured() { return !!accessToken(); }

function productMap() {
  const map = Object.assign({}, DEFAULT_PRODUCT_MAP);
  try {
    const raw = JSON.parse(process.env.GUMROAD_PRODUCT_MAP || '{}');
    if (raw && typeof raw === 'object') for (const k of Object.keys(raw)) map[String(k)] = String(raw[k]);
  } catch (_) { /* a broken map must not invent SKUs — defaults only */ }
  return map;
}

function reportStatus() {
  // Not-armed state is reported through the shared integration-status
  // registry (IRS/1.0 rails): 'NOT CONFIGURED' until the token exists.
  try {
    const status = require('../integration-status');
    if (status && typeof status.platformStatus === 'function') return status.platformStatus(PLATFORM);
  } catch (_) { /* fall through to the local view */ }
  return { status: isConfigured() ? 'OPERATIONAL' : 'NOT CONFIGURED', requiredEnv: ['GUMROAD_ACCESS_TOKEN'] };
}

function verifyPingSignature(rawBody, headers) {
  const secret = pingSecret();
  if (!secret) return { ok: true, skipped: true };
  const provided = String((headers && headers['x-gumroad-signature']) || '').trim();
  const expected = crypto.createHmac('sha256', secret).update(String(rawBody || '')).digest('hex');
  let ok = false;
  try {
    if (provided.length === expected.length) {
      ok = crypto.timingSafeEqual(Buffer.from(provided, 'hex'), Buffer.from(expected, 'hex'));
    }
  } catch (_) { ok = false; }
  return { ok, skipped: false };
}

async function defaultFetchSale(saleId) {
  const res = await fetch(API_BASE + '/v2/sales/' + encodeURIComponent(saleId), {
    headers: { Authorization: 'Bearer ' + accessToken() },
    signal: AbortSignal.timeout(10000),
  });
  const payload = await res.json().catch(() => ({}));
  if (!res.ok || !payload || payload.success !== true || !payload.sale) {
    const err = new Error('gumroad_sale_readback_failed:' + res.status);
    err.status = res.status;
    throw err;
  }
  return payload.sale;
}

function customFieldValue(fields, re) {
  if (!fields) return null;
  const entries = Array.isArray(fields)
    ? fields.map((f) => [f && (f.name || f.label), f && f.value])
    : Object.entries(fields);
  for (const [name, value] of entries) {
    if (name && re.test(String(name)) && value) return String(value);
  }
  return null;
}

/**
 * Verify a ping: signature (when configured) + API read-back of the
 * sale. Returns the API sale record — ping payload fields are used
 * ONLY to find the sale id and the resource name.
 */
async function verifyEvent(ping, deps) {
  const d = deps || {};
  reportStatus();
  if (!isConfigured()) return { ok: false, reason: 'integration_not_armed' };
  const saleId = String((ping && ping.sale_id) || '').trim();
  if (!saleId) return { ok: false, reason: 'missing_sale_id' };
  const fetchSale = typeof d.fetchSale === 'function' ? d.fetchSale : defaultFetchSale;
  let sale;
  try {
    sale = await fetchSale(saleId);
  } catch (e) {
    return { ok: false, reason: 'sale_readback_failed', error: e && e.message };
  }
  if (!sale || String(sale.id || '') !== saleId) return { ok: false, reason: 'sale_mismatch' };
  return { ok: true, event: { ping, sale } };
}

function classifyEvent(verified) {
  const resource = String((verified && verified.ping && verified.ping.resource_name) || 'sale').toLowerCase();
  if (resource === 'sale') {
    const sale = (verified && verified.sale) || {};
    if (sale.refunded === true || sale.disputed === true || sale.chargebacked === true) return 'revoke';
    return 'sale';
  }
  if (resource === 'refund' || resource === 'dispute' || resource === 'cancellation') return 'revoke';
  return 'ignore';
}

function normalizeOrder(verified) {
  const sale = (verified && verified.sale) || {};
  const map = productMap();
  const permalink = String(sale.product_permalink || '').trim();
  const domain = customFieldValue(sale.custom_fields, /domain|website|site|url/i);
  return {
    externalOrderId: String(sale.id || ''),
    sku: Object.prototype.hasOwnProperty.call(map, permalink) ? map[permalink] : null,
    buyerEmail: sale.email || null,
    inputs: domain ? { domain } : {},
    amount: sale.price != null ? Number(sale.price) / 100 : null,
    currency: sale.currency_type || 'USD',
    raw: { permalink, productId: sale.product_id || null },
  };
}

function normalizeRevoke(verified) {
  const sale = (verified && verified.sale) || {};
  const resource = String((verified && verified.ping && verified.ping.resource_name) || '').toLowerCase();
  return {
    externalOrderId: String(sale.id || ''),
    reason: sale.chargebacked ? 'provider_dispute' : (resource === 'cancellation' ? 'provider_cancellation' : 'provider_refund'),
  };
}

/** Full ping handling, used by platform-intake-routes. */
async function handlePing(ping, rawBody, headers, deps) {
  const sig = verifyPingSignature(rawBody, headers);
  if (!sig.ok) return { status: 401, body: { ok: false, error: 'bad_signature' } };
  const core = require('../fulfil-orders');
  const verified = await verifyEvent(ping, deps);
  if (!verified.ok) {
    const notArmed = verified.reason === 'integration_not_armed';
    return { status: notArmed ? 503 : 502, body: { ok: false, error: verified.reason } };
  }
  const kind = classifyEvent(verified.event);
  if (kind === 'ignore') return { status: 200, body: { ok: true, ignored: true } };
  if (kind === 'revoke') {
    const out = core.processRevoke(module.exports, normalizeRevoke(verified.event));
    return { status: 200, body: { ok: !!out.ok, revoked: !!out.ok, duplicate: !!out.duplicate, reason: out.reason } };
  }
  const out = await core.processSale(module.exports, normalizeOrder(verified.event), deps);
  return {
    status: 200,
    body: {
      ok: !!out.ok,
      duplicate: !!out.duplicate,
      delivered: !!out.delivered,
      awaitingInput: !!out.awaitingInput,
      routed: out.routed,
      orderId: out.order ? out.order.id : undefined,
    },
  };
}

module.exports = {
  platform: PLATFORM,
  isConfigured,
  reportStatus,
  productMap,
  verifyPingSignature,
  verifyEvent,
  classifyEvent,
  normalizeOrder,
  normalizeRevoke,
  handlePing,
};
