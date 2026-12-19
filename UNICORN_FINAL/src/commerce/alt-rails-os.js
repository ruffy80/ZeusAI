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
function _paddleApiKey() {
  return String(process.env.PADDLE_API_KEY || '').trim();
}
function _paddleWebhookSecret() {
  return String(process.env.PADDLE_WEBHOOK_SECRET || '').trim();
}
function paddleEnv() {
  const raw = String(process.env.PADDLE_ENV || '').trim().toLowerCase();
  if (raw === 'sandbox' || raw === 'test') return 'sandbox';
  if (raw === 'live' || raw === 'production') return 'live';
  if (/^pdl_sdbx_/i.test(_paddleApiKey())) return 'sandbox';
  return 'live';
}
function isPaddleArmed() {
  const key = _paddleApiKey();
  if (!key || key.length < 16) return false;
  if (/^your_|^changeme$|^placeholder|^skip$|^xxx/i.test(key)) return false;
  return true;
}
function isPaddleWebhookArmed() {
  const sec = _paddleWebhookSecret();
  if (!sec || sec.length < 10) return false;
  if (/^your_|^changeme$|^placeholder|^skip$|^xxx/i.test(sec)) return false;
  return true;
}
function isPaddleSettleReady() {
  return isPaddleArmed() && isPaddleWebhookArmed();
}
function verifyPaddleWebhookSignature(rawBodyBuf, sigHeader, secret, opts) {
  const sec = String(secret || _paddleWebhookSecret() || '').trim();
  if (!sec || sec.length < 8) return { ok: false, error: 'paddle_webhook_secret_not_configured' };
  const header = String(sigHeader || '').trim();
  if (!header) return { ok: false, error: 'missing_paddle_signature' };
  const rawBuf = Buffer.isBuffer(rawBodyBuf) ? rawBodyBuf : Buffer.from(String(rawBodyBuf || ''), 'utf8');
  let ts = 0;
  const h1List = [];
  for (const part of header.split(';')) {
    const eq = part.indexOf('=');
    if (eq <= 0) continue;
    const k = part.slice(0, eq).trim();
    const v = part.slice(eq + 1).trim();
    if (k === 'ts') ts = Number(v);
    else if (k === 'h1' && v) h1List.push(v);
  }
  if (!Number.isFinite(ts) || ts <= 0 || h1List.length === 0) {
    return { ok: false, error: 'malformed_paddle_signature' };
  }
  const toleranceSec = Math.max(60, Number((opts && opts.toleranceSec) || process.env.PADDLE_WEBHOOK_TOLERANCE_SEC || 300));
  const nowSec = Math.floor(Date.now() / 1000);
  if (Math.abs(nowSec - ts) > toleranceSec) {
    return { ok: false, error: 'paddle_signature_timestamp_expired', timestamp: ts };
  }
  const signedPayload = Buffer.concat([Buffer.from(String(ts) + ':', 'utf8'), rawBuf]);
  const expectedHex = crypto.createHmac('sha256', sec).update(signedPayload).digest('hex');
  const expectedBuf = Buffer.from(expectedHex, 'utf8');
  const matched = h1List.some((sigHex) => {
    const candBuf = Buffer.from(String(sigHex || '').toLowerCase(), 'utf8');
    if (candBuf.length !== expectedBuf.length) return false;
    try { return crypto.timingSafeEqual(candBuf, expectedBuf); } catch (_) { return false; }
  });
  if (!matched) return { ok: false, error: 'invalid_paddle_signature' };
  return { ok: true, timestamp: ts };
}

function _lemonApiKey() {
  return String(process.env.LEMONSQUEEZY_API_KEY || '').trim();
}
function _lemonStoreId() {
  return String(process.env.LEMONSQUEEZY_STORE_ID || '').trim();
}
function _lemonVariantId() {
  return String(process.env.LEMONSQUEEZY_VARIANT_ID || '').trim();
}
function _lemonWebhookSecret() {
  return String(process.env.LEMONSQUEEZY_WEBHOOK_SECRET || '').trim();
}
function isLemonSqueezyArmed() {
  const key = _lemonApiKey();
  const store = _lemonStoreId();
  const variant = _lemonVariantId();
  if (!key || key.length < 16 || !store || !variant) return false;
  if (/^your_|^changeme$|^placeholder|^skip$|^xxx/i.test(key)) return false;
  return true;
}
function isLemonSqueezyWebhookArmed() {
  const sec = _lemonWebhookSecret();
  if (!sec || sec.length < 8) return false;
  if (/^your_|^changeme$|^placeholder|^skip$|^xxx/i.test(sec)) return false;
  return true;
}
function isLemonSqueezySettleReady() {
  return isLemonSqueezyArmed() && isLemonSqueezyWebhookArmed();
}
function verifyLemonSqueezyWebhookSignature(rawBodyBuf, sigHeader, secret) {
  const sec = String(secret || _lemonWebhookSecret() || '').trim();
  if (!sec || sec.length < 8) return { ok: false, error: 'lemonsqueezy_webhook_secret_not_configured' };
  const sigHex = String(sigHeader || '').trim().toLowerCase();
  if (!sigHex) return { ok: false, error: 'missing_lemonsqueezy_signature' };
  const rawBuf = Buffer.isBuffer(rawBodyBuf) ? rawBodyBuf : Buffer.from(String(rawBodyBuf || ''), 'utf8');
  const expectedHex = crypto.createHmac('sha256', sec).update(rawBuf).digest('hex');
  const expectedBuf = Buffer.from(expectedHex, 'utf8');
  const candBuf = Buffer.from(sigHex, 'utf8');
  if (candBuf.length !== expectedBuf.length) return { ok: false, error: 'invalid_lemonsqueezy_signature' };
  try {
    if (!crypto.timingSafeEqual(candBuf, expectedBuf)) return { ok: false, error: 'invalid_lemonsqueezy_signature' };
  } catch (_) {
    return { ok: false, error: 'invalid_lemonsqueezy_signature' };
  }
  return { ok: true };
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

async function createPaddleTransactionForSovereign(order, opts) {
  if (!order || !order.orderId) throw new Error('order_required');
  if (!isPaddleArmed()) throw new Error('paddle_not_configured');
  const amount = Number(order.subtotal_fiat || 0);
  if (!(amount > 0)) throw new Error('invalid_amount');
  const unitCents = Math.round(amount * 100);
  if (unitCents < 100) throw new Error('paddle_amount_below_minimum');
  const base = String(process.env.PUBLIC_APP_URL || process.env.APP_BASE_URL || 'https://zeusai.pro').replace(/\/$/, '');
  const currency = (String(order.currency || 'USD').trim().toUpperCase() === 'EUR') ? 'EUR' : 'USD';
  const host = paddleEnv() === 'sandbox' ? 'sandbox-api.paddle.com' : 'api.paddle.com';
  const productId = String(process.env.PADDLE_PRODUCT_ID || '').trim();
  const itemPrice = {
    description: String(order.serviceName || order.serviceId || 'ZeusAI Digital Deliverable').slice(0, 120),
    name: String(order.serviceName || order.serviceId || 'ZeusAI Service').slice(0, 120),
    unit_price: { amount: String(unitCents), currency_code: currency },
    tax_mode: 'account_setting',
  };
  if (productId) {
    itemPrice.product_id = productId;
  } else {
    itemPrice.product = {
      name: String(order.serviceName || order.serviceId || 'ZeusAI Service').slice(0, 120),
      tax_category: 'saas',
      description: String(order.serviceName || 'Autonomous AI deliverable by ZeusAI').slice(0, 200),
    };
  }
  const payload = {
    currency_code: currency,
    collection_mode: 'automatic',
    items: [{ quantity: 1, price: itemPrice }],
    custom_data: {
      orderId: String(order.orderId),
      serviceId: String(order.serviceId || ''),
      rail: 'paddle',
    },
    checkout: {
      url: base + '/checkout/' + encodeURIComponent(order.orderId) + '?paddle=success',
    },
  };
  const bodyStr = JSON.stringify(payload);
  const reqFn = (opts && typeof opts.httpsRequest === 'function') ? opts.httpsRequest : https.request;
  const parsed = await new Promise((resolve, reject) => {
    const req = reqFn({
      hostname: host,
      port: 443,
      path: '/transactions',
      method: 'POST',
      headers: {
        Authorization: 'Bearer ' + _paddleApiKey(),
        'Content-Type': 'application/json',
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
    req.on('timeout', () => req.destroy(new Error('paddle_request_timeout')));
    req.on('error', (err) => reject(err));
    req.write(bodyStr);
    req.end();
  });
  const data = parsed.json && parsed.json.data;
  const checkoutUrl = (data && data.checkout && data.checkout.url)
    || (data && data.id ? `https://${paddleEnv() === 'sandbox' ? 'sandbox-' : ''}pay.paddle.io/checkout?_ptxn=${encodeURIComponent(data.id)}` : null);
  if (parsed.status < 200 || parsed.status >= 300 || !data || !data.id || !checkoutUrl) {
    const detail = (parsed.json && parsed.json.error && (parsed.json.error.detail || parsed.json.error.code))
      || ('paddle_http_' + parsed.status);
    throw new Error(String(detail).slice(0, 200));
  }
  return {
    ok: true,
    protocol: PROTOCOL,
    provider: 'paddle',
    merchantOfRecord: true,
    transactionId: data.id,
    url: checkoutUrl,
    status: data.status || 'ready',
    orderId: order.orderId,
    webhookArmed: isPaddleWebhookArmed(),
  };
}

async function createLemonSqueezyCheckoutForSovereign(order, opts) {
  if (!order || !order.orderId) throw new Error('order_required');
  if (!isLemonSqueezyArmed()) throw new Error('lemonsqueezy_not_configured');
  const amount = Number(order.subtotal_fiat || 0);
  if (!(amount > 0)) throw new Error('invalid_amount');
  const unitCents = Math.round(amount * 100);
  if (unitCents < 100) throw new Error('lemonsqueezy_amount_below_minimum');
  const base = String(process.env.PUBLIC_APP_URL || process.env.APP_BASE_URL || 'https://zeusai.pro').replace(/\/$/, '');
  const buyerEmail = String((order.buyer && order.buyer.email) || (opts && opts.email) || '').trim();
  const payload = {
    data: {
      type: 'checkouts',
      attributes: {
        custom_price: unitCents,
        product_options: {
          name: String(order.serviceName || order.serviceId || 'ZeusAI Service').slice(0, 120),
          description: `Order ${order.orderId} · Instant Ed25519 digital delivery`,
          redirect_url: base + '/checkout/' + encodeURIComponent(order.orderId) + '?ls=success',
          receipt_button_text: 'Open Your ZeusAI Delivery',
          receipt_link_url: base + '/checkout/' + encodeURIComponent(order.orderId),
        },
        checkout_options: {
          embed: false,
          media: false,
          logo: true,
          desc: true,
          discount: false,
        },
        checkout_data: Object.assign(
          { custom: { orderId: String(order.orderId), serviceId: String(order.serviceId || '') } },
          buyerEmail && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(buyerEmail) ? { email: buyerEmail } : {}
        ),
        test_mode: String(process.env.LEMONSQUEEZY_TEST_MODE || '') === '1',
      },
      relationships: {
        store: { data: { type: 'stores', id: _lemonStoreId() } },
        variant: { data: { type: 'variants', id: _lemonVariantId() } },
      },
    },
  };
  const bodyStr = JSON.stringify(payload);
  const reqFn = (opts && typeof opts.httpsRequest === 'function') ? opts.httpsRequest : https.request;
  const parsed = await new Promise((resolve, reject) => {
    const req = reqFn({
      hostname: 'api.lemonsqueezy.com',
      port: 443,
      path: '/v1/checkouts',
      method: 'POST',
      headers: {
        Authorization: 'Bearer ' + _lemonApiKey(),
        Accept: 'application/vnd.api+json',
        'Content-Type': 'application/vnd.api+json',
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
    req.on('timeout', () => req.destroy(new Error('lemonsqueezy_request_timeout')));
    req.on('error', (err) => reject(err));
    req.write(bodyStr);
    req.end();
  });
  const data = parsed.json && parsed.json.data;
  const url = data && data.attributes && data.attributes.url;
  if (parsed.status < 200 || parsed.status >= 300 || !data || !data.id || !url) {
    const detail = (parsed.json && Array.isArray(parsed.json.errors) && parsed.json.errors[0] && parsed.json.errors[0].detail)
      || ('lemonsqueezy_http_' + parsed.status);
    throw new Error(String(detail).slice(0, 200));
  }
  return {
    ok: true,
    protocol: PROTOCOL,
    provider: 'lemonsqueezy',
    merchantOfRecord: true,
    checkoutId: data.id,
    url,
    orderId: order.orderId,
    webhookArmed: isLemonSqueezyWebhookArmed(),
  };
}

/**
 * Self-Healing Smart Card Router:
 * Automatically routes Card / Apple Pay / Google Pay buyers to the best live,
 * settle-ready provider with real-time in-request failover:
 *   Paddle (MoR) → LemonSqueezy (MoR) → Stripe → PayPal Guest Card → NOWPayments
 */
function selectBestCardRail() {
  const order = [];
  if (isPaddleSettleReady()) order.push('paddle');
  if (isLemonSqueezySettleReady()) order.push('lemonsqueezy');
  if (isStripeSettleReady()) order.push('stripe');
  if (isPaypalArmed()) order.push('paypal');
  if (isNowPaymentsArmed()) order.push('nowpayments');
  return order;
}

async function createSmartCardCheckoutForSovereign(order, opts) {
  const candidates = selectBestCardRail();
  const attempts = [];
  for (const rail of candidates) {
    try {
      if (rail === 'paddle') {
        const r = await createPaddleTransactionForSovereign(order, opts);
        return { ok: true, provider: 'paddle', merchantOfRecord: true, url: r.url, refId: r.transactionId, raw: r, attempts };
      }
      if (rail === 'lemonsqueezy') {
        const r = await createLemonSqueezyCheckoutForSovereign(order, opts);
        return { ok: true, provider: 'lemonsqueezy', merchantOfRecord: true, url: r.url, refId: r.checkoutId, raw: r, attempts };
      }
      if (rail === 'stripe') {
        const r = await createStripeCheckoutSessionForSovereign(order, opts);
        return { ok: true, provider: 'stripe', merchantOfRecord: false, url: r.url, refId: r.sessionId, raw: r, attempts };
      }
      if (rail === 'paypal') {
        const r = await createPaypalOrderForSovereign(order);
        return { ok: true, provider: 'paypal', merchantOfRecord: false, url: r.approveHref, refId: r.paypalOrderId, raw: r, attempts };
      }
      if (rail === 'nowpayments') {
        const r = await createNowPaymentsInvoiceForSovereign(order, { payCurrency: 'any' });
        return { ok: true, provider: 'nowpayments', merchantOfRecord: false, url: r.invoiceUrl, refId: r.invoiceId, raw: r, attempts };
      }
    } catch (e) {
      attempts.push({ rail, error: String((e && e.message) || e).slice(0, 140) });
    }
  }
  const err = new Error('all_card_rails_unavailable');
  err.attempts = attempts;
  throw err;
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
    paddleArmed: isPaddleArmed(),
    paddleWebhookArmed: isPaddleWebhookArmed(),
    paddleSettleReady: isPaddleSettleReady(),
    paddleEnv: paddleEnv(),
    lemonSqueezyArmed: isLemonSqueezyArmed(),
    lemonSqueezyWebhookArmed: isLemonSqueezyWebhookArmed(),
    lemonSqueezySettleReady: isLemonSqueezySettleReady(),
    smartCardOrder: selectBestCardRail(),
    honesty: 'Optional fiat/MoR rails; BTC direct remains always-on primary settle path.',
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
  paddleEnv,
  isPaddleArmed,
  isPaddleWebhookArmed,
  isPaddleSettleReady,
  verifyPaddleWebhookSignature,
  createPaddleTransactionForSovereign,
  isLemonSqueezyArmed,
  isLemonSqueezyWebhookArmed,
  isLemonSqueezySettleReady,
  verifyLemonSqueezyWebhookSignature,
  createLemonSqueezyCheckoutForSovereign,
  selectBestCardRail,
  createSmartCardCheckoutForSovereign,
  paypalEnv,
  classifyPaypalBuyerError,
  createPaypalOrderForSovereign,
  capturePaypalOrder,
  createNowPaymentsInvoiceForSovereign,
  getStatus,
};
