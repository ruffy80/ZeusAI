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
const { readSettlementLedger, resolveCommerceDir } = require('../lib/settlements');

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
const COMMERCE_DIR = resolveCommerceDir();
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
  const { ok, totals } = readSettlementLedger({ withCosts: false });
  let total = 0;
  try {
    if (portal && typeof portal._stats === 'function') total = Number(portal._stats().orders || 0);
  } catch (_) {}
  return {
    ok,
    total: Math.max(total, totals.realPaidOrders),
    paid: totals.realPaidOrders,
    paid30d: totals.trailing30dPaidOrders,
    revenueUsd: totals.grossRevenueUsd,
    revenue30dUsd: totals.trailing30dGrossUsd,
    testPaid: totals.testOrSmokeOrdersExcluded,
    testRevenueUsd: totals.testRevenueUsd,
    reversedOrders: totals.reversedOrders,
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
    ok: orders.ok,
    generatedAt: new Date().toISOString(),
    source: 'reality-metrics (SQLite + JSONL ledgers, no Math.random, smoke-test receipts excluded)',
    customers: _customerCount(),
    orders: { total: orders.total, paid: orders.paid, paid30d: orders.paid30d, reversed: orders.reversedOrders },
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
      note: 'Smoke, invalid and unsupported payments excluded from USD revenue. Amount includes smoke receipts only.',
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
      whatIsMissing: orders.paid === 0 ? 'No retained USD settlement with payment evidence.' : null,
    },
  };
}

module.exports = { snapshot, _customerCount, _orderStats, _entitlementCount, _leadStats };
