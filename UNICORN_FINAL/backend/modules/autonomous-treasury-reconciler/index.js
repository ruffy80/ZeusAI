// =====================================================================
// OWNERSHIP: Acest fișier este proprietatea exclusivă a lui Vladoi Ionut
// Email: vladoi_ionut@yahoo.com
// BTC Address: bc1q4f7e66z87mdfj56kz0dj5hvcnpmh0qh4wuv22e
// Protocol: ATRO/1.0 — Autonomous Treasury, Net-Profit Reconciler & Recovery Plane
// Orice copiere, modificare sau distribuție neautorizată este interzisă.
// =====================================================================

'use strict';

const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');
const { readSettlementLedger, resolveCommerceDir } = require('../../lib/settlements');

const PROTOCOL = 'ATRO/1.0';
const APP_ROOT = path.resolve(__dirname, '..', '..', '..');
const DOMAIN = (process.env.PUBLIC_APP_URL || 'https://zeusai.pro')
  .replace(/^['"]|['"]$/g, '')
  .replace(/\/+$/, '');
const OWNER_BTC = (process.env.BTC_WALLET_ADDRESS || process.env.OWNER_BTC_ADDRESS || 'bc1q4f7e66z87mdfj56kz0dj5hvcnpmh0qh4wuv22e')
  .replace(/^['"]|['"]$/g, '')
  .trim();
const SWEEP_THRESHOLD_USD = Math.max(50, Number(process.env.TREASURY_SWEEP_THRESHOLD_USD || 250));

const EXPLORERS = [
  'https://mempool.space/api',
  'https://blockstream.info/api',
  'https://mempool.emzy.de/api',
];

const TEST_EMAIL = /^(smoke@zeusai\.pro|test@test\.com|example@example\.com)$/i;

function resolveDataDir() {
  const dir = process.env.ATRO_DATA_DIR
    || (process.env.ZEUS_STATE_DIR ? path.join(process.env.ZEUS_STATE_DIR, 'treasury-reconciler') : null)
    || path.join(APP_ROOT, 'data', 'treasury-reconciler');
  try { fs.mkdirSync(dir, { recursive: true }); } catch (_) {}
  return dir;
}

function readJsonlSafe(filePath) {
  try {
    if (!fs.existsSync(filePath)) return [];
    const lines = fs.readFileSync(filePath, 'utf8').split('\n').filter(Boolean);
    const out = [];
    for (const line of lines) {
      try { out.push(JSON.parse(line)); } catch (_) {}
    }
    return out;
  } catch (_) {
    return [];
  }
}

function canonicalJson(obj) {
  if (obj === null || typeof obj !== 'object') return JSON.stringify(obj);
  if (Array.isArray(obj)) return '[' + obj.map(canonicalJson).join(',') + ']';
  const keys = Object.keys(obj).sort();
  return '{' + keys.map((k) => JSON.stringify(k) + ':' + canonicalJson(obj[k])).join(',') + '}';
}

function loadEd25519Keypair() {
  const keyFile = process.env.SITE_SIGN_KEY_FILE
    || path.join(os.homedir(), '.unicorn-keys', 'site-sign.pem');
  try {
    if (fs.existsSync(keyFile)) {
      const pem = fs.readFileSync(keyFile, 'utf8');
      const privateKey = crypto.createPrivateKey(pem);
      const publicKey = crypto.createPublicKey(privateKey);
      return {
        privateKey,
        publicKey,
        publicKeyBase64: publicKey.export({ type: 'spki', format: 'der' }).toString('base64'),
        keySource: 'site_persistent_ed25519',
      };
    }
  } catch (_) {}
  const pair = crypto.generateKeyPairSync('ed25519');
  return {
    privateKey: pair.privateKey,
    publicKey: pair.publicKey,
    publicKeyBase64: pair.publicKey.export({ type: 'spki', format: 'der' }).toString('base64'),
    keySource: 'ephemeral_ed25519',
  };
}

class AutonomousTreasuryReconciler {
  constructor() {
    this.protocol = PROTOCOL;
    this.startedAt = new Date().toISOString();
    this.keys = loadEd25519Keypair();
    this.lastReconcile = null;
    this.lastOnChainAudit = null;
    this.lastRecoverySweep = null;
    this.reconciledOrderIds = new Set();
    this.sweepsExecuted = 0;
  }

  _signPayload(payloadObj) {
    const raw = Buffer.from(canonicalJson(payloadObj), 'utf8');
    return crypto.sign(null, raw, this.keys.privateKey).toString('base64');
  }

  /**
   * 1. Single Source of Truth Deduplicated Multi-Rail Net-Profit Reconciliation
   * Strictly separates REAL verified settlements from smoke/test orders. Never invents GMV.
   */
  reconcileLedger({ readOnly = false } = {}) {
    const { ok, totals, records } = readSettlementLedger();

    const byRail = {
      btc: { orders: 0, grossUsd: 0, feeUsd: 0, netUsd: 0, sats: 0, custody: 'direct_owner_self_custody' },
      paypal: { orders: 0, grossUsd: 0, feeUsd: 0, netUsd: 0, sats: 0, custody: 'merchant_balance_sweep_eligible' },
      nowpayments: { orders: 0, grossUsd: 0, feeUsd: 0, netUsd: 0, sats: 0, custody: 'gateway_balance_sweep_eligible' },
      stripe: { orders: 0, grossUsd: 0, feeUsd: 0, netUsd: 0, sats: 0, custody: 'merchant_balance_sweep_eligible' },
      card: { orders: 0, grossUsd: 0, feeUsd: 0, netUsd: 0, sats: 0, custody: 'merchant_balance_sweep_eligible' },
    };

    let newlyReconciled = 0;
    for (const rec of records) {
      const bucket = byRail[rec.rail];
      bucket.orders += 1;
      bucket.grossUsd = Number((bucket.grossUsd + rec.grossUsd).toFixed(2));
      bucket.feeUsd = Number((bucket.feeUsd + rec.feeUsd).toFixed(2));
      bucket.netUsd = rec.netUsd == null || bucket.netUsd == null ? null : Number((bucket.netUsd + rec.netUsd).toFixed(2));
      bucket.sats += rec.sats;

      if (!readOnly && !this.reconciledOrderIds.has(rec.orderId)) {
        this.reconciledOrderIds.add(rec.orderId);
        newlyReconciled += 1;
        // A settlement is evidence of conversion. Global AI costs cannot
        // be assigned to an individual order as realized product profit.
        if (rec.netUsd == null) continue;
        try {
          const cege = require('../cognitive-evolution-genome');
          if (cege && typeof cege.recordOutcome === 'function') {
            cege.recordOutcome({
              domain: 'conversion_proof_magnet',
              success: rec.netUsd > 0,
              lesson: `Settlement via ${rec.rail} for ${rec.serviceId} contributed $${rec.netUsd} after estimated rail fees and affiliate costs, before AI costs.`,
              source: 'atro_verified_settlement',
            });
          }
        } catch (_) {}
      }
    }

    // Treasury sweep recommendations when custodial rail balances exceed threshold
    const sweepAlerts = [];
    for (const railKey of ['paypal', 'nowpayments', 'stripe', 'card']) {
      if (byRail[railKey].netUsd >= SWEEP_THRESHOLD_USD) {
        sweepAlerts.push({
          rail: railKey,
          availableNetUsd: byRail[railKey].netUsd,
          thresholdUsd: SWEEP_THRESHOLD_USD,
          action: `Sweep $${byRail[railKey].netUsd} from ${railKey} into owner cold Bitcoin self-custody (${OWNER_BTC}).`,
        });
      }
    }

    const report = {
      ok,
      protocol: PROTOCOL,
      reconciledAt: new Date().toISOString(),
      inventsRevenue: false,
      ownerBtcAddress: OWNER_BTC,
      totals: { ...totals, newlyReconciled },
      profitBasis: 'Retained USD settlements less estimated rail fees, recorded affiliate payouts and recorded AI cost. Excludes unrecorded expenses.',
      byRail,
      sweepThresholdUsd: SWEEP_THRESHOLD_USD,
      sweepAlerts,
    };

    if (!readOnly) this.lastReconcile = report;
    return report;
  }

  /**
   * 2. Live Multi-Explorer On-Chain Bitcoin Treasury Audit
   * Cross-checks live blockchain balance of OWNER_BTC and feeds real health into ASRI/1.0.
   */
  async reconcileOnChainBtc({ dryRunStats = null } = {}) {
    const t0 = Date.now();
    let stats = dryRunStats;
    let explorerUsed = dryRunStats ? 'dry_run' : null;
    let lastError = null;

    if (!stats && process.env.NODE_ENV !== 'test') {
      for (const base of EXPLORERS) {
        try {
          const r = await fetch(`${base}/address/${OWNER_BTC}`, {
            method: 'GET',
            headers: { 'User-Agent': 'ZeusAI-ATRO/1.0', Connection: 'close' },
            signal: AbortSignal.timeout(6500),
          });
          if (!r.ok) throw new Error('http_' + r.status);
          const data = await r.json();
          if (data && data.chain_stats) {
            stats = data;
            explorerUsed = base;
            break;
          }
        } catch (e) {
          lastError = String((e && e.message) || e).slice(0, 120);
        }
      }
    }

    const latencyMs = Date.now() - t0;
    const ok = Boolean(stats && stats.chain_stats);

    // Feed real live rail telemetry into ASRI/1.0!
    try {
      const asri = require('../autonomous-runtime-immunity');
      if (asri && typeof asri.recordRailProbe === 'function') {
        asri.recordRailProbe('btc-mempool-primary', { ok, latencyMs, detail: ok ? (explorerUsed || 'ok') : (lastError || 'mempool_error') });
      }
    } catch (_) {}

    const ledger = this.lastReconcile || this.reconcileLedger();
    const confirmedReceivedSats = ok ? Number(stats.chain_stats.funded_txo_sum || 0) : null;
    const confirmedSpentSats = ok ? Number(stats.chain_stats.spent_txo_sum || 0) : null;
    const confirmedBalanceSats = ok ? (confirmedReceivedSats - confirmedSpentSats) : null;
    const mempoolReceivedSats = ok ? Number((stats.mempool_stats && stats.mempool_stats.funded_txo_sum) || 0) : null;
    const ledgerBtcSats = ledger.byRail.btc.sats || 0;

    const audit = {
      ok,
      protocol: PROTOCOL,
      auditedAt: new Date().toISOString(),
      ownerBtcAddress: OWNER_BTC,
      explorerUsed,
      latencyMs,
      error: ok ? null : (lastError || 'offline_or_test_mode'),
      onChain: ok ? {
        confirmedReceivedSats,
        confirmedSpentSats,
        confirmedBalanceSats,
        mempoolReceivedSats,
        txCount: Number(stats.chain_stats.tx_count || 0),
      } : null,
      ledgerBtcSats,
      varianceSats: ok ? (confirmedReceivedSats - ledgerBtcSats) : null,
    };

    this.lastOnChainAudit = audit;
    return audit;
  }

  /**
   * 3. Autonomous Multi-Stage Abandoned-Checkout Recovery Coordinator
   * Identifies pending (>15m) & recently expired (60m–24h) checkouts and prepares fresh
   * multi-rail Resume Checkout links (NEVER resending dead expired BTC sat quotes!).
   */
  runRecoverySweep() {
    const commerceDir = resolveCommerceDir();
    const rows = readJsonlSafe(path.join(commerceDir, 'orders.jsonl'));
    const latest = new Map();
    for (const r of rows) {
      if (r && r.orderId) latest.set(r.orderId, r);
    }

    const nowMs = Date.now();
    const candidates = [];

    for (const o of latest.values()) {
      if (!o || !['pending', 'expired'].includes(o.status)) continue;
      const email = String((o.buyer && o.buyer.email) || '').trim();
      if (!email || TEST_EMAIL.test(email) || Boolean(o.mock)) continue;

      const createdMs = Date.parse(o.created_at || 0) || Number(o.created_at_ms || 0);
      if (!createdMs) continue;
      const ageMin = Math.round((nowMs - createdMs) / 60000);
      if (ageMin < 15 || ageMin > 24 * 60) continue;

      const stage = o.status === 'pending' ? 'stage_1_live_nudge' : 'stage_2_fresh_remint';
      const resumeUrl = `${DOMAIN}/checkout/?plan=${encodeURIComponent(o.serviceId || 'instant-website-audit')}&resume=${encodeURIComponent(o.orderId)}`;
      candidates.push({
        orderId: o.orderId,
        serviceId: o.serviceId,
        status: o.status,
        ageMin,
        stage,
        resumeUrl,
        freshQuoteRequired: o.status === 'expired',
      });
    }

    this.sweepsExecuted += 1;
    const sweep = {
      ok: true,
      protocol: PROTOCOL,
      sweptAt: new Date().toISOString(),
      sweepsExecuted: this.sweepsExecuted,
      candidatesFound: candidates.length,
      neverResendsExpiredBtcQuote: true,
      candidates: candidates.slice(0, 25),
    };

    this.lastRecoverySweep = sweep;
    try {
      const p = path.join(resolveDataDir(), 'recovery-sweeps.jsonl');
      fs.appendFileSync(p, JSON.stringify({ at: sweep.sweptAt, candidatesFound: sweep.candidatesFound }) + '\n', 'utf8');
    } catch (_) {}
    return sweep;
  }

  /**
   * 4. Public Zero-PII Ed25519-Signed Sovereign Treasury & Autonomy Attestation
   * Served at /.well-known/treasury-autonomy.json
   */
  getTreasurySnapshot() {
    const ledger = this.reconcileLedger({ readOnly: true });
    const payload = {
      protocol: PROTOCOL,
      name: 'ZeusAI Autonomous Treasury, Net-Profit & Self-Healing Revenue Plane',
      domain: DOMAIN,
      issuedAt: new Date().toISOString(),
      inventsRevenue: false,
      ownerBtcSelfCustody: OWNER_BTC,
      paymentRailsLive: ['Bitcoin Direct (-10%, 0% fee)', 'PayPal Live', 'NOWPayments Live (Multi-Crypto + Card)'],
      totals: ledger.totals,
      profitBasis: ledger.profitBasis,
      byRail: ledger.byRail,
      sweepAlertsCount: ledger.sweepAlerts.length,
      onChainAudit: this.lastOnChainAudit ? {
        ok: this.lastOnChainAudit.ok,
        auditedAt: this.lastOnChainAudit.auditedAt,
        explorerUsed: this.lastOnChainAudit.explorerUsed,
        confirmedBalanceSats: this.lastOnChainAudit.onChain ? this.lastOnChainAudit.onChain.confirmedBalanceSats : null,
      } : null,
      recoveryCoordinator: {
        sweepsExecuted: this.sweepsExecuted,
        neverResendsExpiredBtcQuote: true,
      },
    };

    const payloadHash = crypto.createHash('sha256').update(canonicalJson(payload)).digest('hex');
    const signature = this._signPayload({ payloadHash, payload });

    return {
      ok: true,
      payload,
      attestation: {
        algorithm: 'Ed25519',
        keySource: this.keys.keySource,
        payloadHash,
        signature,
        publicKeyBase64: this.keys.publicKeyBase64,
      },
    };
  }

  getStatus() {
    const ledger = this.lastReconcile || this.reconcileLedger({ readOnly: true });
    return {
      ok: ledger.ok,
      module: 'autonomous-treasury-reconciler',
      protocol: PROTOCOL,
      startedAt: this.startedAt,
      totals: ledger.totals,
      sweepAlerts: ledger.sweepAlerts,
      lastOnChainAudit: this.lastOnChainAudit,
      lastRecoverySweep: this.lastRecoverySweep,
    };
  }

  health() {
    const ledger = this.lastReconcile || this.reconcileLedger({ readOnly: true });
    return {
      ok: Boolean(ledger && ledger.ok),
      protocol: PROTOCOL,
      realPaidOrders: ledger.totals.realPaidOrders,
      trueNetProfitUsd: ledger.totals.trueNetProfitUsd,
      sweepAlertsCount: ledger.sweepAlerts.length,
    };
  }
}

const reconciler = new AutonomousTreasuryReconciler();
module.exports = reconciler;
