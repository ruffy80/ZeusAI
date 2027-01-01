'use strict';

/**
 * adapters/whop.js — PLATFORM-INTAKE/1.0 (WP-150)
 *
 * Whop webhook intake. Every webhook is verified with the Standard
 * Webhooks scheme (webhook-id . webhook-timestamp . raw body,
 * HMAC-SHA256 keyed by the base64 secret behind the `whsec_` prefix)
 * before any field in it is trusted.
 *
 * Config (owner one-time setup):
 *   WHOP_WEBHOOK_SECRET — the webhook signing secret from the Whop
 *                         dashboard (whsec_…). Without it the adapter
 *                         is NOT ARMED and fails closed.
 *   WHOP_API_KEY        — company API key; recorded for the setup
 *                         checklist, not needed by the webhook path.
 *   WHOP_PRODUCT_MAP    — JSON { whop_product_id: sku }. Product ids
 *                         are account-specific, so there are NO
 *                         built-in defaults: an unmapped product is
 *                         routed to the team queue, never guessed.
 *
 * Events: payment.succeeded / membership.activated → settle +
 * deliver; payment.refunded / dispute events → revoke. The buyer's
 * domain is read from checkout metadata; when it is absent, the
 * order takes the claim-link path (fulfil-orders) — the domain is
 * never guessed.
 */

const crypto = require('crypto');

const PLATFORM = 'whop';
const TIMESTAMP_TOLERANCE_SEC = 300;

function webhookSecret() { return String(process.env.WHOP_WEBHOOK_SECRET || '').trim(); }
function isConfigured() { return !!webhookSecret(); }

function productMap() {
  const map = {};
  try {
    const raw = JSON.parse(process.env.WHOP_PRODUCT_MAP || '{}');
    if (raw && typeof raw === 'object') for (const k of Object.keys(raw)) map[String(k)] = String(raw[k]);
  } catch (_) { /* a broken map must not invent SKUs — empty map */ }
  return map;
}

function reportStatus() {
  // Not-armed state is reported through the shared integration-status
  // registry (IRS/1.0 rails): 'NOT CONFIGURED' until the secret exists.
  try {
    const status = require('../integration-status');
    if (status && typeof status.platformStatus === 'function') return status.platformStatus(PLATFORM);
  } catch (_) { /* fall through to the local view */ }
  return { status: isConfigured() ? 'OPERATIONAL' : 'NOT CONFIGURED', requiredEnv: ['WHOP_WEBHOOK_SECRET'] };
}

function secretKey(secret) {
  const b64 = String(secret || '').replace(/^whsec_/, '');
  try { return Buffer.from(b64, 'base64'); } catch (_) { return Buffer.alloc(0); }
}

/**
 * Standard Webhooks verification. Returns { ok } or { ok:false,
 * reason }. Signature comparison is constant-time; any of the
 * (possibly several) v1 signatures in the header may match.
 */
function verifySignature(rawBody, headers) {
  const secret = webhookSecret();
  if (!secret) return { ok: false, reason: 'integration_not_armed' };
  const id = String((headers && headers['webhook-id']) || '').trim();
  const timestamp = String((headers && headers['webhook-timestamp']) || '').trim();
  const signatureHeader = String((headers && headers['webhook-signature']) || '').trim();
  if (!id || !timestamp || !signatureHeader) return { ok: false, reason: 'missing_signature_headers' };
  const ts = Number(timestamp);
  if (!Number.isFinite(ts) || Math.abs(Date.now() / 1000 - ts) > TIMESTAMP_TOLERANCE_SEC) {
    return { ok: false, reason: 'timestamp_out_of_tolerance' };
  }
  const signedContent = id + '.' + timestamp + '.' + String(rawBody || '');
  const expected = crypto.createHmac('sha256', secretKey(secret)).update(signedContent).digest();
  const candidates = signatureHeader.split(/\s+/).map((part) => {
    const comma = part.indexOf(',');
    return (comma >= 0 ? part.slice(comma + 1) : part).trim();
  }).filter(Boolean);
  for (const cand of candidates) {
    let buf;
    try { buf = Buffer.from(cand, 'base64'); } catch (_) { continue; }
    if (buf.length === expected.length && crypto.timingSafeEqual(buf, expected)) return { ok: true };
  }
  return { ok: false, reason: 'bad_signature' };
}

async function verifyEvent(raw, deps) {
  reportStatus();
  const rawBody = raw && raw.rawBody;
  const headers = (raw && raw.headers) || {};
  const sig = verifySignature(rawBody, headers);
  if (!sig.ok) return { ok: false, reason: sig.reason };
  let event;
  try { event = JSON.parse(String(rawBody || '{}')); }
  catch (_) { return { ok: false, reason: 'invalid_json' }; }
  return { ok: true, event };
}

function eventType(event) {
  return String((event && (event.type || event.action)) || '').toLowerCase();
}

function classifyEvent(verified) {
  const t = eventType(verified && verified.event);
  if (t === 'payment.succeeded' || t === 'membership.activated') return 'sale';
  if (t === 'payment.refunded' || t === 'payment.dispute.created' || t === 'dispute.created' || t === 'dispute.updated') return 'revoke';
  return 'ignore';
}

function dataOf(event) { return (event && event.data && typeof event.data === 'object') ? event.data : {}; }

function productIdOf(data) {
  return String(
    data.product_id
    || (data.product && data.product.id)
    || (data.plan && data.plan.product_id)
    || (data.plan && data.plan.product && data.plan.product.id)
    || ''
  ).trim();
}

function domainOf(data) {
  const spots = [
    data.metadata,
    data.checkout_metadata,
    (data.checkout_configuration && data.checkout_configuration.metadata),
    (data.plan && data.plan.metadata),
  ];
  for (const meta of spots) {
    if (meta && typeof meta === 'object') {
      const v = meta.domain || meta.website || meta.site || meta.url;
      if (v) return String(v);
    }
  }
  return null;
}

function amountOf(data) {
  // Whop reports money in the currency's minor unit (cents) on the
  // payment fields below; membership payloads carry the plan price
  // in the same unit. Anything else is recorded as null rather than
  // guessed — delivery never depends on the amount.
  const centsFields = ['final_amount', 'amount_after_fees', 'amount_paid', 'total', 'price'];
  for (const f of centsFields) {
    if (data[f] != null && Number.isFinite(Number(data[f]))) return Number(data[f]) / 100;
  }
  if (data.plan && data.plan.initial_price != null && Number.isFinite(Number(data.plan.initial_price))) {
    return Number(data.plan.initial_price) / 100;
  }
  return null;
}

function candidateExternalIds(data) {
  return [data.id, data.membership_id, data.payment_id, data.most_recent_payment_id]
    .map((v) => String(v || '').trim()).filter(Boolean);
}

function normalizeOrder(verified) {
  const event = (verified && verified.event) || {};
  const data = dataOf(event);
  const map = productMap();
  const productId = productIdOf(data);
  const domain = domainOf(data);
  return {
    externalOrderId: String(data.id || ''),
    altExternalIds: candidateExternalIds(data).filter((c) => c !== String(data.id || '')),
    sku: productId && Object.prototype.hasOwnProperty.call(map, productId) ? map[productId] : null,
    buyerEmail: (data.user && data.user.email) || data.email || data.buyer_email || null,
    inputs: domain ? { domain } : {},
    amount: amountOf(data),
    currency: data.currency || (data.plan && data.plan.currency) || 'USD',
    raw: { productId, eventType: eventType(event) },
  };
}

function normalizeRevoke(verified) {
  const event = (verified && verified.event) || {};
  const data = dataOf(event);
  const t = eventType(event);
  return {
    externalOrderId: String(data.payment_id || data.id || ''),
    altExternalIds: candidateExternalIds(data),
    reason: t.includes('dispute') ? 'provider_dispute' : 'provider_refund',
  };
}

/** Full webhook handling, used by platform-intake-routes. */
async function handleWebhook(rawBody, headers, deps) {
  const core = require('../fulfil-orders');
  const verified = await verifyEvent({ rawBody, headers }, deps);
  if (!verified.ok) {
    const notArmed = verified.reason === 'integration_not_armed';
    return { status: notArmed ? 503 : 401, body: { ok: false, error: verified.reason } };
  }
  const kind = classifyEvent(verified);
  if (kind === 'ignore') return { status: 200, body: { ok: true, ignored: true, type: eventType(verified.event) } };
  if (kind === 'revoke') {
    const norm = normalizeRevoke(verified);
    let order = core.getByExternal(PLATFORM, norm.externalOrderId);
    if (!order) {
      for (const alt of norm.altExternalIds || []) {
        order = core.getByExternal(PLATFORM, alt);
        if (order) break;
      }
    }
    if (!order) return { status: 200, body: { ok: false, reason: 'order_not_found' } };
    const out = core.revokeOrder(order, norm);
    return { status: 200, body: { ok: !!out.ok, revoked: !!out.ok, duplicate: !!out.duplicate } };
  }
  // Sale: payment.succeeded and membership.activated for the same
  // purchase carry different ids — collapse onto the first order
  // that any candidate id already created.
  const data = dataOf(verified.event);
  for (const cand of candidateExternalIds(data)) {
    const existing = core.getByExternal(PLATFORM, cand);
    if (existing) {
      return { status: 200, body: { ok: true, duplicate: true, orderId: existing.id, delivered: existing.state === 'delivered' } };
    }
  }
  const out = await core.processSale(module.exports, normalizeOrder(verified), deps);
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
  verifySignature,
  verifyEvent,
  classifyEvent,
  normalizeOrder,
  normalizeRevoke,
  handleWebhook,
};
