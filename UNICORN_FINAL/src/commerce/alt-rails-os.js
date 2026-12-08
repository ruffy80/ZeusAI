'use strict';

/**
 * Alt Rails OS — PayPal + NOWPayments helpers for sovereign checkout.
 * Honesty: never invent approve/invoice URLs when secrets are missing.
 * BTC remains the primary rail; these are optional armed add-ons.
 */

const crypto = require('crypto');
const https = require('https');

const PROTOCOL = 'AROS/1.0';

function _paypalClientId() {
  return String(process.env.PAYPAL_CLIENT_ID || '').trim();
}
function _paypalSecret() {
  return String(process.env.PAYPAL_CLIENT_SECRET || process.env.PAYPAL_SECRET || '').trim();
}
function isPaypalArmed() {
  const id = _paypalClientId();
  const secret = _paypalSecret();
  if (!id || !secret || id.length < 8 || secret.length < 8) return false;
  if (/^your_|^changeme$|^placeholder|^skip$/i.test(id) || /^your_|^changeme$|^placeholder|^skip$/i.test(secret)) return false;
  return true;
}
function isNowPaymentsArmed() {
  const key = String(process.env.NOWPAYMENTS_API_KEY || '').trim();
  if (!key || key.length < 8) return false;
  if (/^your_|^changeme$|^placeholder|^skip$/i.test(key)) return false;
  return true;
}
function isNowPaymentsIpnArmed() {
  const key = String(process.env.NOWPAYMENTS_IPN_SECRET || '').trim();
  if (!key || key.length < 8) return false;
  if (/^your_|^changeme$|^placeholder|^skip$/i.test(key)) return false;
  return true;
}
function _stripeSecretKey() {
  return String(process.env.STRIPE_SECRET_KEY || '').trim();
}
function _stripeWebhookSecret() {
  return String(process.env.STRIPE_WEBHOOK_SECRET || '').trim();
}
function isStripeArmed() {
  const key = _stripeSecretKey();
  if (!key || key.length < 16) return false;
  if (/^your_|^changeme$|^placeholder|^skip$|^xxx|^sk_(test|live)_xxx/i.test(key)) return false;
  return /^(?:sk|rk)_(?:test|live)_/i.test(key);
}
function isStripeWebhookArmed() {
  const secret = _stripeWebhookSecret();
  if (!secret || secret.length < 8) return false;
  if (/^your_|^changeme$|^placeholder|^skip$|^xxx|^whsec_xxx/i.test(secret)) return false;
  return true;
}
function isStripeSettleReady() {
  return isStripeArmed() && isStripeWebhookArmed();
}
function verifyStripeWebhookSignature(rawBodyBuf, sigHeader, secret, opts) {
  const sec = String(secret || _stripeWebhookSecret() || '').trim();
  if (!sec || sec.length < 8) return { ok: false, error: 'stripe_webhook_secret_not_configured' };
  const header = String(sigHeader || '').trim();
  if (!header) return { ok: false, error: 'missing_stripe_signature' };
  const rawBuf = Buffer.isBuffer(rawBodyBuf) ? rawBodyBuf : Buffer.from(String(rawBodyBuf || ''), 'utf8');
  let ts = 0;
  const v1List = [];
  for (const part of header.split(',')) {
    const eq = part.indexOf('=');
    if (eq <= 0) continue;
    const k = part.slice(0, eq).trim();
    const v = part.slice(eq + 1).trim();
    if (k === 't') ts = Number(v);
    else if (k === 'v1' && v) v1List.push(v);
  }
  if (!Number.isFinite(ts) || ts <= 0 || v1List.length === 0) {
    return { ok: false, error: 'malformed_stripe_signature' };
  }
  const toleranceSec = Math.max(60, Number((opts && opts.toleranceSec) || process.env.STRIPE_WEBHOOK_TOLERANCE_SEC || 300));
  const nowSec = Math.floor(Date.now() / 1000);
  if (Math.abs(nowSec - ts) > toleranceSec) {
    return { ok: false, error: 'stripe_signature_timestamp_expired', timestamp: ts };
  }
  const signedPayload = Buffer.concat([Buffer.from(String(ts) + '.', 'utf8'), rawBuf]);
  const expectedHex = crypto.createHmac('sha256', sec).update(signedPayload).digest('hex');
  const expectedBuf = Buffer.from(expectedHex, 'utf8');
  const matched = v1List.some((sigHex) => {
    const candBuf = Buffer.from(String(sigHex || '').toLowerCase(), 'utf8');
    if (candBuf.length !== expectedBuf.length) return false;
    try {
      return crypto.timingSafeEqual(candBuf, expectedBuf);
    } catch (_) {
      return false;
    }
  });
  if (!matched) return { ok: false, error: 'invalid_stripe_signature' };
  return { ok: true, timestamp: ts };
}

function paypalEnv() {
  // Prefer explicit env; in production default to live (matches secrets.js).
  // Sandbox only when explicitly requested — avoids accidental merchant/sandbox mismatch.
  const raw = String(process.env.PAYPAL_ENV || process.env.PAYPAL_MODE || '').trim().toLowerCase();
  if (raw === 'sandbox' || raw === 'test') return 'sandbox';
  if (raw === 'live' || raw === 'production') return 'live';
  if (String(process.env.NODE_ENV || '').toLowerCase() === 'production') return 'live';
  return 'sandbox';
}

function _paypalBaseUrl() {
  return paypalEnv() === 'live'
    ? 'https://api-m.paypal.com'
    : 'https://api-m.sandbox.paypal.com';
}

/**
 * Classify PayPal buyer-facing failures for honest UX (never invent paid).
 * Seller-self-pay is a PayPal platform rule — we cannot bypass it in code.
 */
function classifyPaypalBuyerError(detail) {
  const s = String(detail || '').toLowerCase();
  if (
    /seller for this purchase|account of the seller|cannot.?pay.?self|same.?account|merchant.?account|logging into the account of the seller/.test(s)
  ) {
    return {
      code: 'paypal_seller_self_pay',
      message: 'PayPal blocked this login because it is the ZeusAI merchant account. Log out of PayPal (or use a private window), then pay with a buyer PayPal account / guest card — or use Bitcoin / card-crypto below.',
    };
  }
  if (/instrument.?declined|payer.?cannot.?pay|payment.?denied/.test(s)) {
    return {
      code: 'paypal_payer_declined',
      message: 'PayPal declined the payment. Try another PayPal buyer account, or pay with Bitcoin / card-crypto on this invoice.',
    };
  }
  return null;
}

async function _paypalAccessToken() {
  if (!isPaypalArmed()) throw new Error('paypal_not_configured');
  if (typeof fetch !== 'function') throw new Error('fetch_unavailable');
  const r = await fetch(_paypalBaseUrl() + '/v1/oauth2/token', {
    method: 'POST',
    headers: {
      Authorization: 'Basic ' + Buffer.from(_paypalClientId() + ':' + _paypalSecret()).toString('base64'),
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: 'grant_type=client_credentials',
  });
  if (!r.ok) throw new Error('paypal_auth_failed:' + r.status);
  const d = await r.json();
  if (!d || !d.access_token) throw new Error('paypal_auth_empty');
  return d.access_token;
}

async function createPaypalOrderForSovereign(order) {
  if (!order || !order.orderId) throw new Error('order_required');
  if (!isPaypalArmed()) throw new Error('paypal_not_configured');
  const amount = Number(order.subtotal_fiat || 0);
  if (!(amount > 0)) throw new Error('invalid_amount');
  const base = String(process.env.PUBLIC_APP_URL || process.env.APP_BASE_URL || 'https://zeusai.pro').replace(/\/$/, '');
  // cancel lands on invoice with durable failover UI (BTC / NOW) — never a dead end
  const returnUrl = base + '/checkout/' + encodeURIComponent(order.orderId) + '?paypal=return';
  const cancelUrl = base + '/checkout/' + encodeURIComponent(order.orderId) + '?paypal=cancel';
  const token = await _paypalAccessToken();
  // Bias toward buyer/guest checkout — never prefill merchant payer email.
  // Prefer BILLING (guest card path). Avoid brand_name inside payment_source
  // experience_context — live PayPal returns 422 INCOMPATIBLE_PARAMETER_VALUE.
  const orderCurrency = (String(order.currency || 'USD').toUpperCase() === 'EUR') ? 'EUR' : 'USD';
  const purchaseUnits = [{
    reference_id: order.orderId,
    custom_id: order.orderId,
    description: String(order.serviceName || order.serviceId || 'ZeusAI').slice(0, 120),
    amount: { currency_code: orderCurrency, value: amount.toFixed(2) },
  }];
  const applicationContext = {
    brand_name: 'ZeusAI',
    landing_page: 'BILLING',
    shipping_preference: 'NO_SHIPPING',
    user_action: 'PAY_NOW',
    return_url: returnUrl,
    cancel_url: cancelUrl,
  };
  const experience = {
    payment_method_preference: 'IMMEDIATE_PAYMENT_REQUIRED',
    locale: 'en-US',
    landing_page: 'GUEST_CHECKOUT',
    shipping_preference: 'NO_SHIPPING',
    user_action: 'PAY_NOW',
    return_url: returnUrl,
    cancel_url: cancelUrl,
  };
  const buyerHint = 'Use a buyer PayPal account or guest checkout — not the ZeusAI merchant login.';

  async function _create(payload) {
    const res = await fetch(_paypalBaseUrl() + '/v2/checkout/orders', {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const text = await res.text().catch(() => '');
    let json = null;
    try { json = text ? JSON.parse(text) : null; } catch (_) { json = null; }
    return { res, text, json };
  }

  // Attempt 1: payment_source guest checkout (no brand_name in experience_context).
  let attempt = await _create({
    intent: 'CAPTURE',
    purchase_units: purchaseUnits,
    payment_source: { paypal: { experience_context: experience } },
  });
  // Attempt 2: classic application_context BILLING (proven path).
  if (!attempt.res.ok) {
    attempt = await _create({
      intent: 'CAPTURE',
      purchase_units: purchaseUnits,
      application_context: applicationContext,
    });
  }
  // Attempt 3: minimal NO_PREFERENCE (last resort — still valid Orders API).
  if (!attempt.res.ok) {
    attempt = await _create({
      intent: 'CAPTURE',
      purchase_units: purchaseUnits,
      application_context: {
        brand_name: 'ZeusAI',
        landing_page: 'NO_PREFERENCE',
        user_action: 'PAY_NOW',
        return_url: returnUrl,
        cancel_url: cancelUrl,
      },
    });
  }
  if (!attempt.res.ok) {
    throw new Error('paypal_order_create_failed:' + attempt.res.status + (attempt.text ? (':' + attempt.text.slice(0, 160)) : ''));
  }
  const d = attempt.json || {};
  const links = Array.isArray(d.links) ? d.links : [];
  const approvalUrl = ((links.find((l) => l.rel === 'payer-action') || links.find((l) => l.rel === 'approve') || {}).href || null);
  if (!approvalUrl) throw new Error('paypal_approve_link_missing');
  return {
    ok: true,
    protocol: PROTOCOL,
    provider: 'paypal',
    paypalOrderId: d.id,
    approveHref: approvalUrl,
    status: d.status,
    returnUrl,
    cancelUrl,
    env: paypalEnv(),
    buyerHint,
  };
}

async function capturePaypalOrder(paypalOrderId) {
  if (!paypalOrderId || !/^[A-Za-z0-9_-]{1,100}$/.test(paypalOrderId)) {
    throw new Error('invalid_paypal_order_id');
  }
  if (!isPaypalArmed()) throw new Error('paypal_not_configured');
  const token = await _paypalAccessToken();
  const r = await fetch(_paypalBaseUrl() + '/v2/checkout/orders/' + encodeURIComponent(paypalOrderId) + '/capture', {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
  });
  if (!r.ok) {
    let detail = '';
    try { detail = await r.text(); } catch (_) {}
    throw new Error('paypal_capture_failed:' + r.status + (detail ? (':' + detail.slice(0, 200)) : ''));
  }
  const capture = await r.json();
  const captureStatus = String(capture && capture.status || '').toUpperCase();
  const unitOk = Array.isArray(capture && capture.purchase_units)
    && capture.purchase_units.some((u) => {
      const caps = u && u.payments && u.payments.captures;
      return Array.isArray(caps) && caps.some((c) => String(c.status || '').toUpperCase() === 'COMPLETED');
    });
  if (captureStatus !== 'COMPLETED' && !unitOk) {
    const err = new Error('paypal_capture_incomplete');
    err.status = captureStatus;
    throw err;
  }
  const completed = (() => {
    try {
      const units = Array.isArray(capture.purchase_units) ? capture.purchase_units : [];
      for (const u of units) {
        const caps = u && u.payments && u.payments.captures;
        if (!Array.isArray(caps)) continue;
        for (const c of caps) {
          if (String(c && c.status || '').toUpperCase() === 'COMPLETED') {
            return { unit: u, capture: c };
          }
        }
      }
    } catch (_) {}
    return null;
  })();
  const unit = completed && completed.unit;
  const completedCapture = completed && completed.capture;
  const captureId = (completedCapture && completedCapture.id) || (capture && capture.id) || null;
  const amountValue = completedCapture && completedCapture.amount && completedCapture.amount.value;
  const currency = String((completedCapture && completedCapture.amount && completedCapture.amount.currency_code) || '').toUpperCase();
  const amount = Number(amountValue);
  const customId = String((unit && unit.custom_id) || '').trim();
  const referenceId = String((unit && unit.reference_id) || '').trim();
  if (!captureId) throw new Error('paypal_capture_id_missing');
  if (!Number.isFinite(amount) || !(amount > 0)) throw new Error('paypal_capture_amount_missing');
  if (!currency) throw new Error('paypal_capture_currency_missing');
  if (!customId && !referenceId) throw new Error('paypal_capture_order_reference_missing');
  return {
    ok: true,
    status: captureStatus,
    paypalOrderId,
    captureId,
    amount,
    currency,
    custom_id: customId || null,
    customId: customId || null,
    reference_id: referenceId || null,
    referenceId: referenceId || null,
    capture,
  };
}

async function createNowPaymentsInvoiceForSovereign(order, opts) {
  if (!order || !order.orderId) throw new Error('order_required');
  if (!isNowPaymentsArmed()) throw new Error('nowpayments_not_configured');
  const amount = Number(order.subtotal_fiat || 0);
  if (!(amount > 0)) throw new Error('invalid_amount');
  const base = String(process.env.PUBLIC_APP_URL || process.env.APP_BASE_URL || 'https://zeusai.pro').replace(/\/$/, '');
  const np = require('../../backend/modules/nowPayments');
  const payCurrency = opts && opts.payCurrency ? String(opts.payCurrency).toLowerCase() : null;
  const invoice = await np.createInvoice({
    amountUsd: amount,
    itemName: order.serviceName || order.serviceId || 'ZeusAI',
    itemId: order.serviceId,
    clientId: (order.buyer && order.buyer.email) || null,
    orderId: order.orderId,
    payCurrency: payCurrency || undefined,
    successUrl: base + '/checkout/' + encodeURIComponent(order.orderId) + '?np=success',
    cancelUrl: base + '/checkout/' + encodeURIComponent(order.orderId) + '?np=cancel',
  });
  if (!invoice || invoice.ok === false || !invoice.id) {
    throw new Error((invoice && (invoice.reason || invoice.error || invoice.message)) || 'nowpayments_create_failed');
  }
  const invoiceUrl = invoice.invoice_url || invoice.invoiceUrl || null;
  if (!invoiceUrl) throw new Error('nowpayments_invoice_url_missing');
  return {
    ok: true,
    protocol: PROTOCOL,
    provider: 'nowpayments',
    invoiceId: invoice.id,
    invoiceUrl,
    orderId: order.orderId,
    ipnArmed: isNowPaymentsIpnArmed(),
  };
}

async function createStripeCheckoutSessionForSovereign(order, opts) {
  if (!order || !order.orderId) throw new Error('order_required');
  if (!isStripeArmed()) throw new Error('stripe_not_configured');
  const amount = Number(order.subtotal_fiat || 0);
  if (!(amount > 0)) throw new Error('invalid_amount');
  const unitAmount = Math.round(amount * 100);
  if (unitAmount < 50) throw new Error('stripe_amount_below_minimum');
  const base = String(process.env.PUBLIC_APP_URL || process.env.APP_BASE_URL || 'https://zeusai.pro').replace(/\/$/, '');
  const currency = String(order.currency || 'USD').trim().toLowerCase();
  const params = new URLSearchParams();
  params.set('mode', 'payment');
  params.set('payment_method_types[0]', 'card');
  params.set('success_url', base + '/checkout/' + encodeURIComponent(order.orderId) + '?stripe=success&session_id={CHECKOUT_SESSION_ID}');
  params.set('cancel_url', base + '/checkout/' + encodeURIComponent(order.orderId) + '?stripe=cancel');
  params.set('client_reference_id', String(order.orderId));
  params.set('metadata[orderId]', String(order.orderId));
  params.set('metadata[serviceId]', String(order.serviceId || ''));
  params.set('metadata[rail]', 'card');
  const buyerEmail = String((order.buyer && order.buyer.email) || (opts && opts.email) || '').trim();
  if (buyerEmail && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(buyerEmail)) {
    params.set('customer_email', buyerEmail);
  }
  params.set('line_items[0][quantity]', '1');
  params.set('line_items[0][price_data][currency]', currency);
  params.set('line_items[0][price_data][unit_amount]', String(unitAmount));
  params.set('line_items[0][price_data][product_data][name]', String(order.serviceName || order.serviceId || 'ZeusAI Service').slice(0, 120));

  const bodyStr = params.toString();
  const apiKey = _stripeSecretKey();
  const reqFn = (opts && typeof opts.httpsRequest === 'function') ? opts.httpsRequest : https.request;

  const parsed = await new Promise((resolve, reject) => {
    const req = reqFn({
      hostname: 'api.stripe.com',
      port: 443,
      path: '/v1/checkout/sessions',
      method: 'POST',
      headers: {
        Authorization: 'Bearer ' + apiKey,
        'Content-Type': 'application/x-www-form-urlencoded',
        'Content-Length': Buffer.byteLength(bodyStr),
        'User-Agent': 'ZeusAI-SovereignCommerce/1.0',
      },
      timeout: 15000,
    }, (res) => {
      const chunks = [];
      res.on('data', (c) => chunks.push(Buffer.isBuffer(c) ? c : Buffer.from(c)));
      res.on('end', () => {
        const raw = Buffer.concat(chunks).toString('utf8');
        let json = null;
        try { json = JSON.parse(raw); } catch (_) { json = null; }
        resolve({ status: res.statusCode || 500, json, raw });
      });
    });
    req.on('timeout', () => {
      req.destroy(new Error('stripe_request_timeout'));
    });
    req.on('error', (err) => reject(err));
    req.write(bodyStr);
    req.end();
  });

  if (parsed.status < 200 || parsed.status >= 300 || !parsed.json || !parsed.json.id || !parsed.json.url) {
    const detail = (parsed.json && parsed.json.error && (parsed.json.error.message || parsed.json.error.code))
      || ('stripe_http_' + parsed.status);
    throw new Error(String(detail).slice(0, 200));
  }
  return {
    ok: true,
    protocol: PROTOCOL,
    provider: 'stripe',
    sessionId: parsed.json.id,
    url: parsed.json.url,
    paymentStatus: parsed.json.payment_status || 'unpaid',
    orderId: order.orderId,
    webhookArmed: isStripeWebhookArmed(),
  };
}

function getStatus() {
  return {
    ok: true,
    name: 'alt-rails-os',
    protocol: PROTOCOL,
    paypalArmed: isPaypalArmed(),
    paypalEnv: paypalEnv(),
    nowpaymentsArmed: isNowPaymentsArmed(),
    nowpaymentsIpnArmed: isNowPaymentsIpnArmed(),
    stripeArmed: isStripeArmed(),
    stripeWebhookArmed: isStripeWebhookArmed(),
    stripeSettleReady: isStripeSettleReady(),
    honesty: 'Optional rails; BTC direct remains primary settle path.',
  };
}

module.exports = {
  PROTOCOL,
  isPaypalArmed,
  isNowPaymentsArmed,
  isNowPaymentsIpnArmed,
  isStripeArmed,
  isStripeWebhookArmed,
  isStripeSettleReady,
  verifyStripeWebhookSignature,
  createStripeCheckoutSessionForSovereign,
  paypalEnv,
  classifyPaypalBuyerError,
  createPaypalOrderForSovereign,
  capturePaypalOrder,
  createNowPaymentsInvoiceForSovereign,
  getStatus,
};
