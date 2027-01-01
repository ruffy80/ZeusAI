'use strict';

/**
 * platform-intake-routes.js — PLATFORM-INTAKE/1.0 (WP-148..150)
 *
 * The HTTP surface for platform intake, kept out of src/index.js so
 * the handlers stay unit-testable. index.js delegates three routes:
 *
 *   POST /api/webhooks/gumroad        (sale ping, form-encoded)
 *   POST /api/webhooks/whop           (Standard Webhooks, raw JSON)
 *   POST /api/platform-intake/claim   ({ token, domain } JSON)
 *
 * Fail-closed: an adapter whose credentials are not configured
 * answers 503 integration_not_armed and reports that state through
 * integration-status.js — the route exists, the platform stays
 * visibly unarmed, and nothing is delivered on an unverified event.
 */

const querystring = require('querystring');

const MAX_BODY = 256 * 1024;

function readRawBody(req) {
  return new Promise((resolve) => {
    const chunks = [];
    let total = 0;
    let overflow = false;
    req.on('data', (c) => {
      total += c.length;
      if (total > MAX_BODY) { overflow = true; return; }
      chunks.push(c);
    });
    req.on('end', () => resolve(overflow ? null : Buffer.concat(chunks).toString('utf8')));
    req.on('error', () => resolve(null));
  });
}

function sendJson(res, status, body) {
  res.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(body));
}

/** Returns true when the request was a platform-intake route. */
async function handlePlatformWebhook(platform, req, res, deps) {
  const rawBody = await readRawBody(req);
  if (rawBody == null) { sendJson(res, 413, { ok: false, error: 'body_too_large' }); return true; }
  try {
    if (platform === 'gumroad') {
      const adapter = require('./adapters/gumroad');
      const ping = querystring.parse(rawBody);
      // Gumroad also sends custom_fields as a JSON string inside the form.
      if (typeof ping.custom_fields === 'string') {
        try { ping.custom_fields = JSON.parse(ping.custom_fields); } catch (_) { /* read-back wins anyway */ }
      }
      const out = await adapter.handlePing(ping, rawBody, req.headers || {}, deps);
      sendJson(res, out.status, out.body);
      return true;
    }
    if (platform === 'whop') {
      const adapter = require('./adapters/whop');
      const out = await adapter.handleWebhook(rawBody, req.headers || {}, deps);
      sendJson(res, out.status, out.body);
      return true;
    }
    sendJson(res, 404, { ok: false, error: 'unknown_platform' });
    return true;
  } catch (e) {
    sendJson(res, 500, { ok: false, error: 'platform_intake_failed', detail: e && e.message });
    return true;
  }
}

/** POST /api/platform-intake/claim — buyer supplies the missing domain. */
async function handleClaim(req, res, deps) {
  const rawBody = await readRawBody(req);
  let body = {};
  try { body = JSON.parse(rawBody || '{}'); } catch (_) { /* handled below */ }
  const token = String((body && body.token) || '');
  const domain = String((body && body.domain) || '');
  if (!token || !domain) { sendJson(res, 400, { ok: false, error: 'token_and_domain_required' }); return true; }
  try {
    const core = require('./fulfil-orders');
    const out = await core.claimOrder(token, domain, deps);
    sendJson(res, out.ok ? 200 : 400, {
      ok: !!out.ok,
      reason: out.reason,
      delivered: !!(out.order && out.order.state === 'delivered'),
      duplicate: !!out.duplicate,
      orderId: out.order ? out.order.id : undefined,
    });
  } catch (e) {
    sendJson(res, 500, { ok: false, error: 'claim_failed', detail: e && e.message });
  }
  return true;
}

module.exports = { handlePlatformWebhook, handleClaim, readRawBody };
