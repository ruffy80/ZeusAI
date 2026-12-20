// =====================================================================
// OWNERSHIP: Acest fișier este proprietatea exclusivă a lui Vladoi Ionut
// Email: vladoi_ionut@yahoo.com
// BTC Address: bc1q4f7e66z87mdfj56kz0dj5hvcnpmh0qh4wuv22e
// Data: 2026-04-26T12:56:06.111Z
// Orice copiere, modificare sau distribuție neautorizată este interzisă.
// =====================================================================

// =====================================================================
// NOW PAYMENTS — Universal Global Payment Processor
// Acceptă 300+ crypto + carduri bancare din 150+ țări
// Auto-convertește TOTUL la BTC → trimite direct la adresa proprietarului
// Owner BTC: bc1q4f7e66z87mdfj56kz0dj5hvcnpmh0qh4wuv22e
// =====================================================================

'use strict';

const https = require('https');
const crypto = require('crypto');

// Read secrets lazily on every call — QuantumVault injects env vars at
// require-time and ops/tests may rotate or unset them at runtime. A const
// captured at module load goes stale and, worse, lets tests believe the
// provider is unconfigured while a real API key is still in use.
function apiKey() { return process.env.NOWPAYMENTS_API_KEY || ''; }
function ipnSecret() { return process.env.NOWPAYMENTS_IPN_SECRET || ''; }
const OWNER_BTC_ADDRESS = 'bc1q4f7e66z87mdfj56kz0dj5hvcnpmh0qh4wuv22e';
const BASE_URL = process.env.APP_URL || process.env.PUBLIC_APP_URL || 'https://zeusai.pro';
const SANDBOX = process.env.NOWPAYMENTS_SANDBOX === '1';
const PRODUCTION_MODE = process.env.NODE_ENV === 'production';

const pendingPayments = new Map();
const processedConfirmations = new Set();
// Webhook replay guard persists across restarts: a confirmed payment_id
// must never emit payment:confirmed twice, even after a redeploy.
const fs = require('fs');
const path = require('path');
function _seenFile() {
  return process.env.NOWPAYMENTS_SEEN_FILE || path.join(__dirname, '..', '..', 'data', 'nowpayments-seen.jsonl');
}
try {
  for (const line of fs.readFileSync(_seenFile(), 'utf8').split('\n').filter(Boolean)) {
    try { const r = JSON.parse(line); if (r && r.key) processedConfirmations.add(r.key); } catch (_) {}
  }
} catch (_) { /* first run */ }
function _persistConfirmation(key) {
  try {
    fs.mkdirSync(path.dirname(_seenFile()), { recursive: true });
    fs.appendFileSync(_seenFile(), JSON.stringify({ key, at: new Date().toISOString() }) + '\n');
  } catch (_) {}
}

function deepSortObject(value) {
  if (Array.isArray(value)) return value.map(deepSortObject);
  if (!value || typeof value !== 'object') return value;
  return Object.keys(value).sort().reduce((acc, key) => {
    acc[key] = deepSortObject(value[key]);
    return acc;
  }, {});
}

function safeHexEqual(a, b) {
  if (!a || !b || typeof a !== 'string' || typeof b !== 'string') return false;
  const aa = Buffer.from(a, 'hex');
  const bb = Buffer.from(b, 'hex');
  if (!aa.length || !bb.length || aa.length !== bb.length) return false;
  return crypto.timingSafeEqual(aa, bb);
}

function nowRequest(method, path, body) {
  return new Promise((resolve, reject) => {
    const host = SANDBOX ? 'api-sandbox.nowpayments.io' : 'api.nowpayments.io';
    const data = body ? JSON.stringify(body) : null;
    const options = {
      hostname: host,
      path: '/v1' + path,
      method,
      headers: {
        'x-api-key': apiKey(),
        'Content-Type': 'application/json',
        ...(data ? { 'Content-Length': Buffer.byteLength(data) } : {})
      }
    };

    const req = https.request(options, (res) => {
      let raw = '';
      res.on('data', c => { raw += c; });
      res.on('end', () => {
        try { resolve(JSON.parse(raw)); }
        catch (_) { resolve({ error: raw }); }
      });
    });
    req.on('error', reject);
    if (data) req.write(data);
    req.end();
  });
}

async function createInvoice({ amountUsd, itemName, itemId, clientId, successUrl, cancelUrl, payCurrency, orderId: callerOrderId }) {
  if (!apiKey()) {
    // Fail-honest: never mint a phantom np_* id that cannot be confirmed by IPN.
    // Callers must route to ZACC BtcPayments / direct BTC ledger instead.
    return {
      ok: false,
      error: 'nowpayments_not_configured',
      reason: 'nowpayments_not_configured',
      message: 'NOWPayments API key not configured — use direct BTC rail',
      pay_address: OWNER_BTC_ADDRESS,
      pay_currency: 'btc',
      price_amount: amountUsd,
      price_currency: 'usd',
      fallback: false,
    };
  }

  // Prefer sovereign storefront order id (ord_*) so IPN can settle the same invoice.
  const safeCaller = String(callerOrderId || '').trim().slice(0, 64);
  const orderId = (/^ord_[a-zA-Z0-9_-]{6,64}$/.test(safeCaller))
    ? safeCaller
    : ('uf_' + Date.now() + '_' + (itemId || 'svc').toString().slice(0, 8));
  const payload = {
    price_amount: amountUsd,
    price_currency: 'usd',
    order_id: orderId,
    order_description: itemName || 'Unicorn AI Service',
    ipn_callback_url: BASE_URL + '/api/payment/nowpayments/webhook',
    success_url: successUrl || BASE_URL + '/?payment=success&order=' + encodeURIComponent(orderId),
    cancel_url: cancelUrl || BASE_URL + '/?payment=cancel',
    is_fixed_rate: false,
    is_fee_paid_by_user: false
  };
  // Omit pay_currency when caller wants hosted multi-crypto picker ("any").
  const cur = String(payCurrency || '').trim().toLowerCase();
  if (cur && cur !== 'any' && cur !== 'multi') payload.pay_currency = cur;

  const result = await nowRequest('POST', '/invoice', payload);
  if (result.id) {
    pendingPayments.set(result.id.toString(), {
      orderId,
      itemId,
      itemName,
      amountUsd,
      clientId,
      status: 'waiting',
      createdAt: new Date().toISOString()
    });
  }
  return result;
}

async function getPaymentStatus(nowPaymentId) {
  const cached = pendingPayments.get(nowPaymentId.toString());
  if (!apiKey()) return cached || { status: 'unknown' };

  try {
    const result = await nowRequest('GET', '/payment/' + nowPaymentId);
    if (cached && result.payment_status) {
      cached.status = result.payment_status;
      pendingPayments.set(nowPaymentId.toString(), cached);
    }
    return { ...cached, ...result };
  } catch (e) {
    return cached || { status: 'unknown', error: e.message };
  }
}

function verifyWebhookSignature(rawBody, receivedSig) {
  if (!ipnSecret()) return false;
  let parsed;
  try { parsed = JSON.parse(rawBody); }
  catch (_) { return false; }
  const sorted = JSON.stringify(deepSortObject(parsed));
  const sig = crypto.createHmac('sha512', ipnSecret()).update(sorted).digest('hex');
  return safeHexEqual(sig, String(receivedSig || '').toLowerCase());
}

function processWebhook(payload) {
  const { payment_id, payment_status, order_id, price_amount, pay_currency, actually_paid, invoice_id } = payload;
  const id = (payment_id || '').toString();
  if (!id) return { status: 'rejected', reason: 'missing_payment_id' };

  const entry = pendingPayments.get(id) || (invoice_id ? pendingPayments.get(String(invoice_id)) : null) || {};
  const isConfirmed = ['finished', 'confirmed'].includes(payment_status);
  const confirmationKey = `${id}:${payment_status}`;

  if (isConfirmed && processedConfirmations.has(confirmationKey)) {
    return { ...entry, status: payment_status, duplicate: true };
  }

  const updated = {
    ...entry,
    status: payment_status,
    orderId: order_id,
    invoiceId: invoice_id,
    priceAmount: price_amount,
    payCurrency: pay_currency,
    actuallyPaid: actually_paid,
    ...(isConfirmed ? { confirmedAt: new Date().toISOString() } : {})
  };
  pendingPayments.set(id, updated);

  // Always emit payment:status for non-terminal/partial/failed/refunded states so
  // sovereign checkout UX and autonomous monitoring see partial payments & failures live.
  try {
    const { EventEmitter } = require('events');
    if (!(global._unicornEventBus instanceof EventEmitter)) {
      global._unicornEventBus = new EventEmitter();
      try { global._unicornEventBus.setMaxListeners(50); } catch (_) {}
    }
    const eventPayload = {
      provider: 'nowpayments',
      status: payment_status,
      paymentId: id,
      invoiceId: invoice_id,
      orderId: order_id,
      serviceId: entry.itemId,
      clientId: entry.clientId,
      amountUsd: price_amount,
      priceAmount: price_amount,
      actuallyPaid: actually_paid,
      payCurrency: pay_currency,
      price_amount,
      actually_paid,
      invoice_id,
      order_id,
    };
    global._unicornEventBus.emit('payment:status', eventPayload);
    if (isConfirmed) {
      processedConfirmations.add(confirmationKey);
      _persistConfirmation(confirmationKey);
      global._unicornEventBus.emit('payment:confirmed', eventPayload);
    }
  } catch (_) {}

  return updated;
}

async function getSupportedCurrencies() {
  if (!apiKey()) {
    return { currencies: [], error: 'nowpayments_not_configured', configured: false };
  }
  try { return await nowRequest('GET', '/currencies'); }
  catch (_) { return { currencies: [], error: 'nowpayments_currencies_unreachable' }; }
}

async function getMinimumPayment(currency) {
  if (!apiKey()) return { min_amount: 0.001 };
  try { return await nowRequest('GET', '/min-amount?currency_from=' + encodeURIComponent(currency) + '&currency_to=btc'); }
  catch (_) { return { min_amount: 0 }; }
}

async function ping() {
  if (!apiKey()) return { status: 'no_api_key', active: false };
  try {
    const result = await nowRequest('GET', '/status');
    return { status: result.message || 'ok', active: true };
  } catch (e) {
    return { status: 'error', active: false, error: e.message };
  }
}

function getSecurityStatus() {
  const ipnSecretConfigured = !!ipnSecret();
  const apiKeyConfigured = !!apiKey();
  return {
    provider: 'nowpayments',
    apiKeyConfigured,
    ipnSecretConfigured,
    sandbox: SANDBOX,
    productionMode: PRODUCTION_MODE,
    webhookSecurityReady: ipnSecretConfigured,
    secureByDefault: ipnSecretConfigured
  };
}

function isWebhookSecurityReady() {
  return !!ipnSecret();
}

// MeshOrchestrator expects a status function (getStatus)
function getStatus() { return getSecurityStatus(); }

module.exports = {
  createInvoice,
  getPaymentStatus,
  verifyWebhookSignature,
  processWebhook,
  getSupportedCurrencies,
  getMinimumPayment,
  ping,
  getSecurityStatus,
  getStatus,
  isWebhookSecurityReady,
  pendingPayments,
  OWNER_BTC_ADDRESS
};
