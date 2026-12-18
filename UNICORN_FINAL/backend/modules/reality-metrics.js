// =====================================================================
// OWNERSHIP: Acest fișier este proprietatea exclusivă a lui Vladoi Ionut
// Email: vladoi_ionut@yahoo.com
// BTC Address: bc1q4f7e66z87mdfj56kz0dj5hvcnpmh0qh4wuv22e
// Data: 2026-05-01T15:55:13.720Z
// Orice copiere, modificare sau distribuție neautorizată este interzisă.
// =====================================================================

// =====================================================================
// reality-metrics.js — Real KPIs from SQLite, not Math.random()
// Single source of truth for every dashboard. If a number is here, it is
// derived from durable storage. If a number is NOT here, do NOT show it.
// Bilingual logs preserved (EN + RO).
// =====================================================================

'use strict';

const path = require('path');
const fs = require('fs');

let _portal = null;
function getPortal() {
  if (_portal !== null) return _portal;
  // Portal lives in ../../src/commerce/customer-portal (UNICORN_FINAL/src/...)
  const candidates = [
    '../../src/commerce/customer-portal',
    '../commerce/customer-portal',
  ];
  for (const c of candidates) {
    try {
      _portal = require(c);
      if (_portal) return _portal;
    } catch (_) { /* try next */ }
  }
  console.warn('[reality-metrics] portal unavailable on any candidate path');
  _portal = false;
  return null;
}

let _uaic = null;
function getUaic() {
  if (_uaic !== null) return _uaic;
  const candidates = ['../../src/commerce/uaic', '../commerce/uaic'];
  for (const c of candidates) {
    try { _uaic = require(c); if (_uaic) return _uaic; } catch (_) {}
  }
  _uaic = false;
  return null;
}

let _funnelIntel = null;
function getFunnelIntel() {
  if (_funnelIntel !== null) return _funnelIntel;
  try { _funnelIntel = require('./funnel-intelligence'); } catch (_) { _funnelIntel = false; }
  return _funnelIntel || null;
}

// Where commerce orders live (jsonl appended by sovereign-commerce/uaic).
const COMMERCE_DIR = path.resolve(__dirname, '..', '..', 'data', 'commerce');
const RECEIPTS_PATH = path.join(COMMERCE_DIR, 'uaic-receipts.jsonl');
const ENTITLEMENTS_PATH = path.join(COMMERCE_DIR, 'uaic-entitlements.jsonl');
const LEADS_PATH = path.resolve(__dirname, '..', '..', 'data', 'money-machine', 'sales-leads.jsonl');

function _safeReadJsonl(file) {
  try {
    if (!fs.existsSync(file)) return [];
    const txt = fs.readFileSync(file, 'utf8');
    return txt.split('\n').filter(Boolean).map((l) => { try { return JSON.parse(l); } catch (_) { return null; } }).filter(Boolean);
  } catch (_) { return []; }
}

function _customerCount() {
  const portal = getPortal();
  if (!portal) return 0;
  try {
    if (typeof portal._stats === 'function') return Number(portal._stats().customers || 0);
  } catch (_) {}
  return 0;
}

function _orderStats() {
  const portal = getPortal();
  let total = 0; let paid = 0; let revenueUsd = 0;
  let paid30d = 0; let revenue30dUsd = 0;
  let testPaid = 0; let testRevenueUsd = 0;
  const nowMs = Date.now();
  const thirtyDaysAgoMs = nowMs - 30 * 24 * 60 * 60 * 1000;
  const isWithinTrailing30Days = (value) => {
    const paidMs = Date.parse(value || '');
    return Number.isFinite(paidMs) && paidMs >= thirtyDaysAgoMs && paidMs <= nowMs + 5 * 60 * 1000;
  };
  try {
    if (portal && typeof portal._stats === 'function') {
      const s = portal._stats();
      total = Number(s.orders || 0);
    }
  } catch (_) {}
  // Receipts (paid orders) — authoritative for revenue.
  // TRUTH GUARD 2026-06-12: deploy smoke-tests append receipts confirmed via
  // "loopback" (txid: smoke-test-loopback, email smoke@zeusai.pro). Those are
  // NOT real on-chain settlements. A receipt counts as REAL revenue only when
  // its confirmation is not loopback AND the txid looks like an actual
  // on-chain transaction id (64 hex chars). Everything else is surfaced
  // separately as testOrders so dashboards never inflate reality.
  // RO: chitanțele de smoke-test nu se mai numără ca venit real.
  const ONCHAIN_TXID = /^[0-9a-f]{64}$/i;
  const TEST_EMAIL = /^(smoke@zeusai\.pro|test@test\.com)$/i;
  const seenOrderIds = new Set();
  const receipts = _safeReadJsonl(RECEIPTS_PATH);
  for (const r of receipts) {
    if (!r || r.status !== 'paid') continue;
    const oid = String(r.orderId || r.id || '');
    if (oid) seenOrderIds.add(oid);
    const conf = r.confirmation || {};
    const isLoopback = String(conf.by || '') === 'loopback' || String(conf.txid || '') === 'smoke-test-loopback';
    const isTestEmail = TEST_EMAIL.test(String(r.email || ''));
    const hasOnchainTx = ONCHAIN_TXID.test(String(conf.txid || ''));
    const hasVerifiedProvider = ['paypal', 'nowpayments', 'stripe'].includes(String(r.paid_via || r.provider || '').toLowerCase()) && Boolean(r.providerRef || (r.provider_settle && r.provider_settle.providerRef));
    const amountUsd = Number(r.amount || 0);
    if (!isLoopback && !isTestEmail && (hasOnchainTx || hasVerifiedProvider)
        && Number.isFinite(amountUsd) && amountUsd > 0) {
      paid += 1;
      revenueUsd += amountUsd;
      const paidAt = r.paidAt || r.paid_at || conf.at || conf.confirmedAt;
      if (isWithinTrailing30Days(paidAt)) {
        paid30d += 1;
        revenue30dUsd += amountUsd;
      }
    } else {
      testPaid += 1;
      if (Number.isFinite(amountUsd) && amountUsd > 0) testRevenueUsd += amountUsd;
    }
  }
  // Also include verified paid sovereign orders (orders.jsonl — BTC, PayPal, NOWPayments, Stripe)
  const SOV_ORDERS_PATH = path.join(COMMERCE_DIR, 'orders.jsonl');
  const latestByOrder = new Map();
  for (const row of _safeReadJsonl(SOV_ORDERS_PATH)) {
    if (row && row.orderId) latestByOrder.set(row.orderId, row);
  }
  for (const o of latestByOrder.values()) {
    if (!o || o.status !== 'paid' || seenOrderIds.has(o.orderId)) continue;
    seenOrderIds.add(o.orderId);
    const buyerEmail = String((o.buyer && o.buyer.email) || '');
    const isTest = TEST_EMAIL.test(buyerEmail) || Boolean(o.mock) || String(o.paid_via || '') === 'loopback';
    const hasBtcTx = Array.isArray(o.txids) && o.txids.some((t) => ONCHAIN_TXID.test(String(t || '')));
    const hasAltProof = ['paypal', 'nowpayments', 'stripe'].includes(String(o.paid_via || '').toLowerCase())
      && Boolean((o.provider_settle && o.provider_settle.providerRef) || (Array.isArray(o.provider_refs) && o.provider_refs.length > 0));
    const amt = Number(o.subtotal_fiat || 0);
    if (!isTest && (hasBtcTx || hasAltProof) && Number.isFinite(amt) && amt > 0) {
      paid += 1;
      revenueUsd += amt;
      const paidAt = o.paid_at || o.paidAt || (o.provider_settle && o.provider_settle.at);
      if (isWithinTrailing30Days(paidAt)) {
        paid30d += 1;
        revenue30dUsd += amt;
      }
    } else {
      testPaid += 1;
      if (Number.isFinite(amt) && amt > 0) testRevenueUsd += amt;
    }
  }
  if (paid > total) total = paid; // receipts can outlive portal cache
  return {
    total,
    paid,
    paid30d,
    revenueUsd: Math.round(revenueUsd * 100) / 100,
    revenue30dUsd: Math.round(revenue30dUsd * 100) / 100,
    testPaid,
    testRevenueUsd: Math.round(testRevenueUsd * 100) / 100,
  };
}

function _entitlementCount() {
  return _safeReadJsonl(ENTITLEMENTS_PATH).length;
}

function _leadStats() {
  const leads = _safeReadJsonl(LEADS_PATH);
  return {
    total: leads.length,
    last24h: leads.filter((l) => l && l.createdAt && (Date.now() - Date.parse(l.createdAt) < 24 * 3600 * 1000)).length,
  };
}

function snapshot() {
  const orders = _orderStats();
  const leads = _leadStats();
  // Visitors are now REAL (2026-06-12): durable sessions from
  // funnel-intelligence (sendBeacon page_view → per-day unique sessionIds).
  // RO: vizitatorii sunt numărați din sesiuni durabile, nu null.
  let fv = null;
  try { const fi = getFunnelIntel(); fv = fi ? fi.visitors() : null; } catch (_) { fv = null; }
  return {
    ok: true,
    generatedAt: new Date().toISOString(),
    source: 'reality-metrics (SQLite + JSONL ledgers, no Math.random, smoke-test receipts excluded)',
    customers: _customerCount(),
    orders: { total: orders.total, paid: orders.paid, paid30d: orders.paid30d },
    revenue: {
      paidUsd: orders.revenueUsd,
      paid30dUsd: orders.revenue30dUsd,
      windowDays: 30,
      currency: 'USD',
      method: 'verified provider settlement or on-chain BTC txid',
    },
    testOrders: {
      paid: orders.testPaid,
      revenueUsd: orders.testRevenueUsd,
      note: 'Deploy smoke-test receipts (loopback confirmation, no on-chain txid). Never counted as real revenue.',
    },
    entitlements: _entitlementCount(),
    leads: leads,
    funnel: {
      visitors: fv ? fv.last30d : null,
      visitorsToday: fv ? fv.today : null,
      visitors7d: fv ? fv.last7d : null,
      visitorsSource: fv ? fv.source : 'funnel-intelligence not loaded',
      signups: _customerCount(),
      paidCustomers: orders.paid,
      conversionRate: orders.paid > 0 && _customerCount() > 0 ? Math.round((orders.paid / _customerCount()) * 10000) / 100 + '%' : null,
    },
    honesty: {
      simulated: false,
      simulationsRemoved: ['autoViralGrowth Math.random viral score', 'autoRevenue Math.random affiliate volume', 'ai-sales-closer Math.random deal value', '82 empty AdaptiveModule scaffolds', 'smoke-test loopback receipts excluded from paid revenue (2026-06-12)'],
      whatIsMissing: orders.paid === 0 ? 'No verified on-chain paid orders yet — every other metric is 0 by design until first real customer.' : null,
    },
  };
}

module.exports = { snapshot, _customerCount, _orderStats, _entitlementCount, _leadStats };
