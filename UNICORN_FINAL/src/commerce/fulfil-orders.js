'use strict';

/**
 * fulfil-orders.js — PLATFORM-INTAKE/1.0 shared core (WP-148, step 0)
 *
 * The canonical platform-order pipeline. Every external platform
 * (Gumroad, Whop, future intakes) normalizes its sales into ONE
 * record shape here and settles through the SAME delivery pipeline
 * as sovereign checkout (delivery-runner → the runDeliveryForReceipt
 * implementation registered by src/index.js; pay-fulfill provides the
 * idempotent delivery + receipt/artifact email tail).
 *
 * Adapter contract (src/commerce/adapters/*.js):
 *   platform            string id ('gumroad', 'whop', …)
 *   isConfigured()      -> boolean (credentials present in env)
 *   verifyEvent(raw, deps) -> Promise<{ ok, reason?, event }>
 *        The platform event is VERIFIED against the platform itself
 *        (API read-back or webhook signature) — an unverified payload
 *        is never trusted for money facts.
 *   normalizeOrder(event) -> { externalOrderId, sku|null, buyerEmail,
 *        inputs: { domain?, ... }, amount, currency, raw }
 *        sku === null means "we cannot map this product" — the order
 *        is routed to the team queue, never guessed, never delivered.
 *   classifyEvent(event)  -> 'sale' | 'revoke' | 'ignore'
 *   normalizeRevoke(event)-> { externalOrderId, reason }
 *
 * State machine:
 *   received → verified → settled → delivered
 *                                  ↘ awaiting_input (claim link sent;
 *                                     delivery starts when the buyer
 *                                     supplies the missing input)
 *   any post-verified failure → team_queue (dead-letter file; the
 *   TEAM resolves it — never the owner, never a fake success)
 *   delivered/settled → revoked (refund/dispute, idempotent)
 *
 * Persistence: append-only JSONL event fold, same pattern as
 * provider-settle-queue.js / pay-fulfill.js.
 */

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const PROTOCOL = 'PLATFORM-INTAKE/1.0';

const DATA_DIR = process.env.UNICORN_COMMERCE_DIR
  || process.env.COMMERCE_DATA_DIR
  || path.join(__dirname, '..', '..', 'data', 'commerce');
const ORDERS_FILE = path.join(DATA_DIR, 'platform-orders.jsonl');
const DEADLETTER_FILE = path.join(DATA_DIR, 'platform-order-deadletters.jsonl');

const STATES = ['received', 'verified', 'settled', 'delivered', 'awaiting_input', 'team_queue', 'revoked'];

// SKUs whose delivery is meaningless without the buyer's domain.
// For these, a platform order that arrives without a domain goes to
// the claim path (buyer supplies it) instead of a fabricated run.
const DOMAIN_SKU_RE = /^(instant-website-audit|instant-agency-audit|instant-dfy|instant-ai-fix-pack|instant-llms|instant-citation|instant-brand|instant-content-autopilot|instant-hosted-agent|instant-rag|instant-seo)/;

function requiresDomain(sku) {
  return DOMAIN_SKU_RE.test(String(sku || ''));
}

function sha(text) { return crypto.createHash('sha256').update(String(text), 'utf8').digest('hex'); }
function nowIso() { return new Date().toISOString(); }
function ensureDir() { try { fs.mkdirSync(DATA_DIR, { recursive: true }); } catch (_) { /* surfaced on write */ } }

function orderIdFor(platform, externalOrderId) {
  return 'pord_' + sha(String(platform).toLowerCase() + ':' + String(externalOrderId)).slice(0, 20);
}
function receiptIdFor(platform, externalOrderId) {
  return 'por_' + sha('receipt:' + String(platform).toLowerCase() + ':' + String(externalOrderId)).slice(0, 20);
}

const _orders = new Map();
const _deadLetters = new Map();
let _loaded = false;

function _append(file, record) {
  ensureDir();
  fs.appendFileSync(file, JSON.stringify(record) + '\n', 'utf8');
}

function _load() {
  if (_loaded) return;
  _loaded = true;
  try {
    if (fs.existsSync(ORDERS_FILE)) {
      for (const line of fs.readFileSync(ORDERS_FILE, 'utf8').split('\n')) {
        const t = line.trim(); if (!t) continue;
        try { const rec = JSON.parse(t); if (rec && rec.id) _orders.set(rec.id, rec); } catch (_) { /* skip corrupt line */ }
      }
    }
    if (fs.existsSync(DEADLETTER_FILE)) {
      for (const line of fs.readFileSync(DEADLETTER_FILE, 'utf8').split('\n')) {
        const t = line.trim(); if (!t) continue;
        try {
          const rec = JSON.parse(t);
          if (!rec || !rec.orderId) continue;
          if (rec.event === 'resolved') _deadLetters.delete(rec.orderId);
          else _deadLetters.set(rec.orderId, rec);
        } catch (_) { /* skip corrupt line */ }
      }
    }
  } catch (e) {
    console.warn('[fulfil-orders] load failed:', e.message);
  }
}

function _persist(order, event) {
  order.updatedAt = nowIso();
  _orders.set(order.id, order);
  try { _append(ORDERS_FILE, Object.assign({ event: event || 'updated' }, order)); }
  catch (e) { console.warn('[fulfil-orders] persist failed:', e.message); }
  return order;
}

function cleanEmail(raw) {
  const clean = String(raw || '').trim().toLowerCase();
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(clean) ? clean : null;
}

function cleanDomain(raw) {
  let d = String(raw || '').trim().toLowerCase();
  d = d.replace(/^https?:\/\//, '').replace(/^www\./, '').split('/')[0].split('?')[0].trim();
  return /^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)+$/.test(d) ? d : null;
}

/**
 * Create (or return the existing) canonical order for a verified
 * platform sale. Idempotent on (platform, externalOrderId): a replayed
 * webhook/ping returns the same order with duplicate:true and never
 * creates a second delivery.
 */
function createOrder(input) {
  _load();
  const platform = String(input && input.platform || '').trim().toLowerCase();
  const externalOrderId = String(input && input.externalOrderId || '').trim();
  if (!platform || !externalOrderId) return { ok: false, reason: 'platform_and_external_id_required' };
  const id = orderIdFor(platform, externalOrderId);
  const existing = _orders.get(id);
  if (existing) return { ok: true, duplicate: true, order: existing };
  // The primary id itself may be an alias of an existing order
  // (the twin event arriving second, under its own id).
  const byAlias = getByExternal(platform, externalOrderId);
  if (byAlias) return { ok: true, duplicate: true, order: byAlias };
  // Alias collapse: some platforms emit two events with different
  // ids for one purchase (Whop payment vs membership). If any alias
  // already belongs to an order, this sale IS that order.
  const aliases = (Array.isArray(input.aliases) ? input.aliases : [])
    .map((a) => String(a || '').trim())
    .filter((a) => a && a !== externalOrderId);
  for (const alias of aliases) {
    const aliased = getByExternal(platform, alias);
    if (aliased) return { ok: true, duplicate: true, order: aliased };
  }
  const order = {
    id,
    receiptId: receiptIdFor(platform, externalOrderId),
    aliases,
    protocol: PROTOCOL,
    platform,
    externalOrderId,
    idempotencyKey: platform + ':' + externalOrderId,
    sku: input.sku ? String(input.sku) : null,
    buyerEmail: cleanEmail(input.buyerEmail),
    inputs: (input.inputs && typeof input.inputs === 'object') ? input.inputs : {},
    amount: input.amount != null && Number.isFinite(Number(input.amount)) ? Number(input.amount) : null,
    currency: input.currency ? String(input.currency).toUpperCase().slice(0, 8) : null,
    state: 'verified',
    delivery: null,
    claim: null,
    refund: null,
    createdAt: nowIso(),
    updatedAt: nowIso(),
  };
  if (order.inputs.domain) order.inputs.domain = cleanDomain(order.inputs.domain);
  _persist(order, 'created');
  return { ok: true, duplicate: false, order };
}

function get(id) { _load(); return _orders.get(String(id || '')) || null; }

function getByExternal(platform, externalOrderId) {
  _load();
  const direct = _orders.get(orderIdFor(platform, externalOrderId));
  if (direct) return direct;
  const p = String(platform || '').toLowerCase();
  const ext = String(externalOrderId || '');
  for (const o of _orders.values()) {
    if (o.platform === p && Array.isArray(o.aliases) && o.aliases.includes(ext)) return o;
  }
  return null;
}

function list(filter) {
  _load();
  const f = filter || {};
  return Array.from(_orders.values()).filter((o) => {
    if (f.platform && o.platform !== f.platform) return false;
    if (f.state && o.state !== f.state) return false;
    return true;
  });
}

function transition(order, state, patch) {
  if (!order || !STATES.includes(state)) return order;
  order.state = state;
  if (patch && typeof patch === 'object') Object.assign(order, patch);
  return _persist(order, 'state:' + state);
}

/** Dead-letter an order to the TEAM queue. Never routed to the owner. */
function deadLetter(order, reason) {
  if (!order) return null;
  transition(order, 'team_queue');
  const entry = {
    event: 'dead_lettered',
    orderId: order.id,
    receiptId: order.receiptId,
    platform: order.platform,
    externalOrderId: order.externalOrderId,
    sku: order.sku,
    buyerEmail: order.buyerEmail,
    reason: String(reason || 'unknown').slice(0, 200),
    queue: 'team',
    routedTo: 'team-escalation',
    ownerRouted: false,
    deadLetteredAt: nowIso(),
  };
  _deadLetters.set(order.id, entry);
  try { _append(DEADLETTER_FILE, entry); } catch (e) { console.warn('[fulfil-orders] dead-letter persist failed:', e.message); }
  console.warn('[fulfil-orders] order dead-lettered to team queue: ' + order.id + ' (' + order.platform + ') — ' + entry.reason);
  return entry;
}

function listDeadLetters() { _load(); return Array.from(_deadLetters.values()); }

/** The receipt shape the shared delivery pipeline consumes. */
function receiptFor(order) {
  return {
    id: order.receiptId,
    orderId: order.receiptId,
    status: 'paid',
    email: order.buyerEmail,
    customerEmail: order.buyerEmail,
    serviceId: order.sku,
    plan: order.sku,
    services: order.sku ? [order.sku] : [],
    amount: order.amount,
    amountUsd: order.amount,
    currency: order.currency || 'USD',
    inputs: order.inputs || {},
    paid_via: order.platform,
    providerRef: order.externalOrderId,
    meta: { platform: order.platform, externalOrderId: order.externalOrderId, protocol: PROTOCOL },
  };
}

/* ── Default deps (lazily wired to the real pipeline) ─────────────── */

function defaultDeps() {
  return {
    deliver: async (receipt, order) => {
      const payFulfill = require('./pay-fulfill');
      const runner = require('./delivery-runner');
      const res = await payFulfill.settleAndNotify({
        receipt,
        deliveryFn: (r) => runner.runDeliveryForReceipt(r),
        source: 'platform:' + order.platform,
      });
      const d = res && res.delivery;
      return { ok: !!(d && (d.delivered === true || d.alreadyDelivered === true)), detail: d || null };
    },
    notifyClaim: async (order, claimUrl) => {
      const tx = require('./transactional-email');
      const text = [
        'Thank you for your ' + order.platform + ' purchase of ' + (order.sku || 'your ZeusAI service') + '.',
        '',
        'One input is needed before delivery can run: the website domain the service applies to.',
        'Open your order and add the domain here:',
        claimUrl,
        '',
        'Delivery starts from the domain you provide on that page. If the domain is wrong, the delivery would be wrong — so ZeusAI asks instead of guessing.',
      ].join('\n');
      return tx.sendRaw({
        to: order.buyerEmail,
        subject: 'ZeusAI — one input needed to start your delivery',
        text,
        type: 'platform_claim',
        userId: String(order.buyerEmail),
        orderId: order.receiptId,
      });
    },
    signClaimToken: (receiptId) => {
      try {
        const portal = require('./customer-portal');
        if (portal && typeof portal.signOrderAccessToken === 'function') {
          return portal.signOrderAccessToken(receiptId, { ttlMs: 90 * 24 * 3600 * 1000 });
        }
      } catch (_) { /* fall through */ }
      return null;
    },
    verifyClaimToken: (token) => {
      try {
        const portal = require('./customer-portal');
        if (portal && typeof portal.verifyOrderAccessToken === 'function') return portal.verifyOrderAccessToken(token);
      } catch (_) { /* fall through */ }
      return null;
    },
  };
}

function resolveDeps(injected) {
  const d = Object.assign({}, injected || {});
  if (typeof d.deliver !== 'function' || typeof d.notifyClaim !== 'function'
    || typeof d.signClaimToken !== 'function' || typeof d.verifyClaimToken !== 'function') {
    const def = defaultDeps();
    for (const k of Object.keys(def)) if (typeof d[k] !== 'function') d[k] = def[k];
  }
  return d;
}

function claimUrlFor(order, token) {
  const base = String(process.env.PUBLIC_APP_URL || process.env.APP_URL || 'https://zeusai.pro').replace(/\/$/, '');
  return base + '/account?order=' + encodeURIComponent(order.receiptId) + '&token=' + encodeURIComponent(token || '');
}

async function _deliverOrder(order, deps) {
  transition(order, 'settled');
  const receipt = receiptFor(order);
  let out;
  try {
    out = await deps.deliver(receipt, order);
  } catch (e) {
    out = { ok: false, detail: { error: e && e.message ? e.message : String(e) } };
  }
  if (out && out.ok) {
    transition(order, 'delivered', { delivery: { at: nowIso(), detail: out.detail || null } });
    return { ok: true, order, delivered: true };
  }
  deadLetter(order, 'delivery_failed:' + ((out && out.detail && (out.detail.error || out.detail.reason)) || 'not_verified'));
  return { ok: false, order, routed: 'team_queue' };
}

/**
 * Settle one VERIFIED, normalized sale. `normalized` is the adapter's
 * normalizeOrder output. Unknown product → team queue, no delivery.
 * Missing required domain → claim path, no fabricated delivery.
 * Duplicate sale → the original outcome, no second delivery.
 */
async function processSale(adapter, normalized, injectedDeps) {
  const deps = resolveDeps(injectedDeps);
  const created = createOrder({
    platform: adapter.platform,
    externalOrderId: normalized && normalized.externalOrderId,
    aliases: normalized && normalized.altExternalIds,
    sku: normalized && normalized.sku,
    buyerEmail: normalized && normalized.buyerEmail,
    inputs: normalized && normalized.inputs,
    amount: normalized && normalized.amount,
    currency: normalized && normalized.currency,
  });
  if (!created.ok) return { ok: false, reason: created.reason };
  const order = created.order;
  if (created.duplicate) {
    return { ok: true, duplicate: true, order, delivered: order.state === 'delivered', routed: order.state === 'team_queue' ? 'team_queue' : undefined };
  }
  if (!order.sku) {
    deadLetter(order, 'unknown_product');
    return { ok: false, order, routed: 'team_queue', reason: 'unknown_product' };
  }
  if (requiresDomain(order.sku) && !(order.inputs && order.inputs.domain)) {
    const token = deps.signClaimToken(order.receiptId);
    const claimUrl = claimUrlFor(order, token);
    transition(order, 'awaiting_input', { claim: { url: token ? claimUrl : null, sentAt: null } });
    let mail = null;
    if (order.buyerEmail && token) {
      try { mail = await deps.notifyClaim(order, claimUrl); } catch (e) { mail = { ok: false, error: e.message }; }
    }
    if (mail && mail.ok) {
      transition(order, 'awaiting_input', { claim: { url: claimUrl, sentAt: nowIso() } });
    } else {
      deadLetter(order, 'claim_link_undeliverable');
      return { ok: false, order, routed: 'team_queue', reason: 'claim_link_undeliverable' };
    }
    return { ok: true, order, awaitingInput: true, claimUrl };
  }
  return _deliverOrder(order, deps);
}

/**
 * Buyer supplies the missing input through the claim link. Token is
 * verified against the order's receipt id; the domain is attached and
 * the SAME delivery path runs. Never callable without a valid token.
 */
async function claimOrder(token, domainRaw, injectedDeps) {
  const deps = resolveDeps(injectedDeps);
  const verified = deps.verifyClaimToken(token);
  if (!verified || !verified.orderId) return { ok: false, reason: 'invalid_claim_token' };
  _load();
  const order = Array.from(_orders.values()).find((o) => o.receiptId === verified.orderId);
  if (!order) return { ok: false, reason: 'order_not_found' };
  if (order.state === 'delivered') return { ok: true, duplicate: true, order };
  if (order.state === 'revoked') return { ok: false, reason: 'order_revoked' };
  const domain = cleanDomain(domainRaw);
  if (!domain) return { ok: false, reason: 'invalid_domain' };
  order.inputs = Object.assign({}, order.inputs, { domain });
  _persist(order, 'claim:input');
  return _deliverOrder(order, deps);
}

/**
 * Revoke a platform order after a refund/dispute — the provider-revoke
 * pattern: idempotent, recorded, and honest about what was revoked.
 */
function revokeOrder(order, proof) {
  if (!order) return { ok: false, reason: 'order_not_found' };
  if (order.state === 'revoked') return { ok: true, duplicate: true, order };
  const refund = {
    provider: order.platform,
    providerRef: String((proof && proof.externalOrderId) || order.externalOrderId).slice(0, 128),
    reason: String((proof && proof.reason) || 'provider_refund').slice(0, 80),
    at: nowIso(),
    previousState: order.state,
  };
  transition(order, 'revoked', { refund });
  // Referral clawback parity with sovereign revoke (best-effort).
  try { require('../../backend/modules/commercial-layer').clawbackReferral(order.receiptId); } catch (_) { /* optional */ }
  try { require('./referral-engine-real').clawbackRedemption(order.receiptId); } catch (_) { /* optional */ }
  console.log('[fulfil-orders] REVOKED via ' + order.platform, order.id, 'ref=' + refund.providerRef);
  return { ok: true, order };
}

function processRevoke(adapter, normalizedRevoke) {
  const order = getByExternal(adapter.platform, normalizedRevoke && normalizedRevoke.externalOrderId);
  if (!order) return { ok: false, reason: 'order_not_found' };
  return revokeOrder(order, normalizedRevoke);
}

function _resetForTests() {
  _orders.clear();
  _deadLetters.clear();
  _loaded = true;
  try { if (fs.existsSync(ORDERS_FILE)) fs.unlinkSync(ORDERS_FILE); } catch (_) { /* ignore */ }
  try { if (fs.existsSync(DEADLETTER_FILE)) fs.unlinkSync(DEADLETTER_FILE); } catch (_) { /* ignore */ }
}

module.exports = {
  PROTOCOL,
  STATES,
  requiresDomain,
  cleanEmail,
  cleanDomain,
  createOrder,
  get,
  getByExternal,
  list,
  transition,
  deadLetter,
  listDeadLetters,
  receiptFor,
  processSale,
  claimOrder,
  revokeOrder,
  processRevoke,
  _resetForTests,
};
