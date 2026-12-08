'use strict';

/**
 * ACRE/1.0 — Autonomous Sovereign Abandoned-Cart Recovery Engine
 *
 * Scans real pending sovereign orders in data/commerce/orders.jsonl and
 * dispatches zero-duplicate 2-stage recovery emails:
 *   - Stage 1 (15 min – 6 hours): direct 1-click resume link (/checkout/:id)
 *     with all 4 rails (PayPal, Card, NOWPayments, BTC -10%).
 *   - Stage 2 (24 hours – 72 hours): final reminder highlighting instant
 *     -10% Bitcoin discount + instant Ed25519 delivery.
 *
 * Strictly honest: if transactional email is unconfigured, records
 * skipped_email_unconfigured without fabricating sent counts.
 */

const fs = require('fs');
const path = require('path');

const PROTOCOL = 'ACRE/1.0';
const ROOT = path.resolve(__dirname, '../..');
const DEFAULT_ORDERS_FILE = path.join(ROOT, 'data', 'commerce', 'orders.jsonl');
const DEFAULT_STATE_FILE = path.join(ROOT, 'data', 'commerce', 'recovery-sent.json');
const PUBLIC_BASE = String(process.env.PUBLIC_APP_URL || process.env.APP_BASE_URL || 'https://zeusai.pro').replace(/\/+$/, '');

const STAGE1_MIN_MS = 15 * 60 * 1000;
const STAGE1_MAX_MS = 6 * 60 * 60 * 1000;
const STAGE2_MIN_MS = 24 * 60 * 60 * 1000;
const STAGE2_MAX_MS = 72 * 60 * 60 * 1000;

const metrics = {
  lastSweepAt: null,
  sweepsRun: 0,
  stage1Sent: 0,
  stage2Sent: 0,
  skippedNoEmail: 0,
  skippedEmailUnconfigured: 0,
  recoveredPaidCount: 0,
  lastError: null,
};

function loadLatestOrders(ordersFile = DEFAULT_ORDERS_FILE) {
  const byId = new Map();
  try {
    if (!fs.existsSync(ordersFile)) return byId;
    const lines = fs.readFileSync(ordersFile, 'utf8').split('\n');
    for (const line of lines) {
      if (!line.trim()) continue;
      try {
        const obj = JSON.parse(line);
        if (obj && obj.orderId) byId.set(obj.orderId, obj);
      } catch (_) {}
    }
  } catch (_) {}
  return byId;
}

function loadRecoveryState(stateFile = DEFAULT_STATE_FILE) {
  try {
    if (!fs.existsSync(stateFile)) return {};
    return JSON.parse(fs.readFileSync(stateFile, 'utf8') || '{}') || {};
  } catch (_) {
    return {};
  }
}

function saveRecoveryState(recState, stateFile = DEFAULT_STATE_FILE) {
  try {
    fs.mkdirSync(path.dirname(stateFile), { recursive: true });
    fs.writeFileSync(stateFile, JSON.stringify(recState, null, 2), 'utf8');
  } catch (_) {}
}

function buildRecoveryEmail(order, stage) {
  const orderId = String(order.orderId || '');
  const svcName = String(order.serviceName || order.serviceId || 'ZeusAI Service');
  const usd = Number(order.subtotal_fiat || 0).toFixed(2);
  const btcUsd = (Number(order.subtotal_fiat || 0) * 0.9).toFixed(2);
  const resumeUrl = `${PUBLIC_BASE}/checkout/${encodeURIComponent(orderId)}`;

  if (stage === 1) {
    return {
      subject: `Complete your ZeusAI order (${svcName}) — instant activation ready`,
      text: [
        `Hi,`,
        ``,
        `Your ZeusAI order (${svcName} — $${usd} USD) is still open and ready for instant activation.`,
        ``,
        `Resume your checkout in 1 click (PayPal, Card, NOWPayments, or Bitcoin -10%):`,
        resumeUrl,
        ``,
        `Instant delivery & Ed25519 cryptographic receipt unlock automatically the moment payment clears.`,
        `— ZeusAI Autonomous Commerce (${PUBLIC_BASE})`,
      ].join('\n'),
    };
  }

  return {
    subject: `Save 10% with Bitcoin ($${btcUsd}) on your ZeusAI order — ${svcName}`,
    text: [
      `Hi,`,
      ``,
      `Quick reminder: your ZeusAI order (${svcName}) is still saved.`,
      `Pay with Bitcoin directly to save 10% ($${btcUsd} instead of $${usd}), or complete instantly via PayPal, Card, or NOWPayments:`,
      resumeUrl,
      ``,
      `— ZeusAI Autonomous Commerce (${PUBLIC_BASE})`,
    ].join('\n'),
  };
}

async function runRecoverySweep(opts = {}) {
  const now = Number(opts.nowMs || Date.now());
  const ordersFile = opts.ordersFile || DEFAULT_ORDERS_FILE;
  const stateFile = opts.stateFile || DEFAULT_STATE_FILE;
  const dryRun = !!opts.dryRun;

  metrics.sweepsRun += 1;
  metrics.lastSweepAt = new Date(now).toISOString();

  const orders = loadLatestOrders(ordersFile);
  const recState = loadRecoveryState(stateFile);

  let mailer = opts.mailer || null;
  if (!mailer) {
    try { mailer = require('../../src/commerce/transactional-email'); } catch (_) { mailer = null; }
  }
  const emailReady = !!(mailer && typeof mailer.sendEmail === 'function'
    && (typeof mailer.isConfigured !== 'function' || mailer.isConfigured()));

  const dispatched = [];
  let recoveredCount = 0;

  for (const order of orders.values()) {
    const rec = recState[order.orderId] || {};
    if (order.status === 'paid') {
      if (rec.stage1At || rec.stage2At) recoveredCount += 1;
      continue;
    }
    if (order.status !== 'pending') continue;

    const email = String((order.buyer && order.buyer.email) || '').trim().toLowerCase();
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      metrics.skippedNoEmail += 1;
      continue;
    }

    const createdMs = Date.parse(order.created_at || order.createdAt || '') || 0;
    if (!createdMs) continue;
    const ageMs = now - createdMs;

    let targetStage = 0;
    if (!rec.stage1At && ageMs >= STAGE1_MIN_MS && ageMs <= STAGE1_MAX_MS) {
      targetStage = 1;
    } else if (!rec.stage2At && ageMs >= STAGE2_MIN_MS && ageMs <= STAGE2_MAX_MS) {
      targetStage = 2;
    }
    if (!targetStage) continue;

    const msg = buildRecoveryEmail(order, targetStage);
    if (!emailReady && !dryRun) {
      metrics.skippedEmailUnconfigured += 1;
      continue;
    }

    if (!dryRun) {
      try {
        await mailer.sendEmail({ to: email, subject: msg.subject, text: msg.text });
        recState[order.orderId] = Object.assign({}, rec, targetStage === 1
          ? { stage1At: new Date(now).toISOString() }
          : { stage2At: new Date(now).toISOString() });
        if (targetStage === 1) metrics.stage1Sent += 1;
        else metrics.stage2Sent += 1;
        dispatched.push({ orderId: order.orderId, stage: targetStage, emailDomain: email.split('@')[1] || '' });
      } catch (err) {
        metrics.lastError = String((err && err.message) || err).slice(0, 160);
      }
    } else {
      dispatched.push({ orderId: order.orderId, stage: targetStage, dryRun: true });
    }
  }

  metrics.recoveredPaidCount = recoveredCount;
  if (!dryRun && dispatched.length > 0) {
    saveRecoveryState(recState, stateFile);
  }

  return {
    ok: true,
    protocol: PROTOCOL,
    scannedOrders: orders.size,
    emailConfigured: emailReady,
    dispatchedCount: dispatched.length,
    dispatched,
    recoveredPaidCount: recoveredCount,
  };
}

function getStatus() {
  return {
    ok: true,
    protocol: PROTOCOL,
    metrics: Object.assign({}, metrics),
  };
}

module.exports = {
  PROTOCOL,
  loadLatestOrders,
  buildRecoveryEmail,
  runRecoverySweep,
  getStatus,
};
