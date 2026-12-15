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
const DEFAULT_PASSES_FILE = path.join(ROOT, 'data', 'commerce', 'recovery-passes.json');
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
  passesIssued: 0,
  telegramAlertsSent: 0,
  zeroSmtpBrowser: {
    shown: 0,
    resumeClicks: 0,
    paidOpens: 0,
    lastEventAt: null,
  },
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

function _escHtml(s) {
  return String(s == null ? '' : s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function isSyntheticOrNonDeliverableEmail(email) {
  const e = String(email || '').trim().toLowerCase();
  if (!e || !/^[^\s@]+@[^\s@]+\.[a-z]{2,24}$/i.test(e)) return true;
  if (/@(example\.(com|org|net)|localhost|invalid|test\.local|zeusai\.test)$/i.test(e)) return true;
  if (/^(smoke|canary|probe|synthetic|bot|noreply|no-reply)[._+-]/i.test(e)) return true;
  return false;
}

function buildRecoveryEmail(order, stage) {
  const orderId = String(order.orderId || '');
  const svcName = String(order.serviceName || order.serviceId || 'ZeusAI Service');
  const usd = Number(order.subtotal_fiat || 0).toFixed(2);
  const btcUsd = (Number(order.subtotal_fiat || 0) * 0.9).toFixed(2);
  const resumeUrl = `${PUBLIC_BASE}/checkout/${encodeURIComponent(orderId)}`;
  const safeSvc = _escHtml(svcName);
  const safeUrl = _escHtml(resumeUrl);

  if (stage === 1) {
    return {
      subject: `Complete your ZeusAI order (${svcName}) — instant activation ready`,
      text: [
        `Hi,`,
        ``,
        `Your ZeusAI order (${svcName} — $${usd} USD) is still open and ready for instant activation.`,
        ``,
        `Resume your checkout in 1 click (Card / Apple Pay, PayPal, NOWPayments, or Bitcoin -10% at $${btcUsd}):`,
        resumeUrl,
        ``,
        `Instant delivery & Ed25519 cryptographic receipt unlock automatically the moment payment clears.`,
        `— ZeusAI Autonomous Commerce (${PUBLIC_BASE})`,
      ].join('\n'),
      html: `<div style="font-family:-apple-system,Segoe UI,Roboto,sans-serif;max-width:580px;margin:0 auto;background:#0b1020;color:#eaf0ff;padding:24px;border-radius:14px;border:1px solid #1d2a44">`
        + `<div style="font-size:11px;letter-spacing:.08em;text-transform:uppercase;color:#00ffa3;font-weight:800">ZeusAI · Order Ready</div>`
        + `<h2 style="margin:8px 0 10px;color:#fff">${safeSvc} ($${usd} USD)</h2>`
        + `<p style="color:#cbd5e1;line-height:1.55;margin:0 0 16px">Your order is still saved and ready for instant activation. Complete checkout with Card / Apple Pay, PayPal, NOWPayments, or save 10% with Bitcoin ($${btcUsd}).</p>`
        + `<p style="margin:0 0 16px"><a href="${safeUrl}" style="display:inline-block;background:#00ffa3;color:#041018;padding:12px 18px;border-radius:8px;font-weight:800;text-decoration:none">Resume Checkout in 1 Click →</a></p>`
        + `<p style="font-size:12px;color:#64748b;margin:0">Instant file delivery + Ed25519 receipt unlocks automatically · ${PUBLIC_BASE}</p></div>`,
    };
  }

  return {
    subject: `Save 10% with Bitcoin ($${btcUsd}) on your ZeusAI order — ${svcName}`,
    text: [
      `Hi,`,
      ``,
      `Quick reminder: your ZeusAI order (${svcName}) is still saved.`,
      `Pay with Bitcoin directly to save 10% ($${btcUsd} instead of $${usd}), or complete instantly via Card / Apple Pay, PayPal, or NOWPayments:`,
      resumeUrl,
      ``,
      `— ZeusAI Autonomous Commerce (${PUBLIC_BASE})`,
    ].join('\n'),
    html: `<div style="font-family:-apple-system,Segoe UI,Roboto,sans-serif;max-width:580px;margin:0 auto;background:#0b1020;color:#eaf0ff;padding:24px;border-radius:14px;border:1px solid #1d2a44">`
      + `<div style="font-size:11px;letter-spacing:.08em;text-transform:uppercase;color:#ffd166;font-weight:800">ZeusAI · Save 10% with Bitcoin</div>`
      + `<h2 style="margin:8px 0 10px;color:#fff">${safeSvc} — $${btcUsd} BTC (was $${usd})</h2>`
      + `<p style="color:#cbd5e1;line-height:1.55;margin:0 0 16px">Your checkout session is still open. Save 10% automatically with Bitcoin, or complete in seconds with Card / Apple Pay, PayPal, or NOWPayments.</p>`
      + `<p style="margin:0 0 16px"><a href="${safeUrl}" style="display:inline-block;background:#ffd166;color:#041018;padding:12px 18px;border-radius:8px;font-weight:800;text-decoration:none">Complete Order ($${btcUsd} BTC / $${usd} Card) →</a></p>`
      + `<p style="font-size:12px;color:#64748b;margin:0">ZeusAI Autonomous Commerce · ${PUBLIC_BASE}</p></div>`,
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
  const sendFn = mailer && (typeof mailer.sendRaw === 'function'
    ? mailer.sendRaw
    : (typeof mailer.sendEmail === 'function' ? mailer.sendEmail : null));
  const emailReady = !!(sendFn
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
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || (!opts.allowSyntheticEmail && isSyntheticOrNonDeliverableEmail(email))) {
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

    // Zero-SMTP Sovereign Recovery Pass + optional owner Telegram alert (works with or without email)
    if (!dryRun && targetStage === 1 && !rec.passIssuedAt) {
      try {
        const passesFile = opts.passesFile || DEFAULT_PASSES_FILE;
        const passes = loadRecoveryState(passesFile);
        passes[order.orderId] = {
          orderId: order.orderId,
          serviceId: order.serviceId || null,
          serviceName: order.serviceName || order.serviceId || 'ZeusAI Service',
          subtotalUsd: Number(order.subtotal_fiat || 0),
          btcUsd: Number((Number(order.subtotal_fiat || 0) * 0.9).toFixed(2)),
          resumeUrl: `${PUBLIC_BASE}/checkout/${encodeURIComponent(order.orderId)}`,
          issuedAt: new Date(now).toISOString(),
        };
        saveRecoveryState(passes, passesFile);
        recState[order.orderId] = Object.assign({}, rec, { passIssuedAt: new Date(now).toISOString() });
        metrics.passesIssued += 1;
      } catch (_) {}
      const tgToken = String(process.env.TELEGRAM_BOT_TOKEN || '').trim();
      const tgChat = String(process.env.TELEGRAM_CHAT_ID || '').trim();
      if (tgToken && tgChat && process.env.NODE_ENV !== 'test') {
        try {
          const text = `⚡ ZeusAI Open Order (Stage 1 Recovery Pass)\nOrder: ${order.orderId}\nService: ${order.serviceName || order.serviceId}\nAmount: $${Number(order.subtotal_fiat || 0).toFixed(2)} USD\nResume: ${PUBLIC_BASE}/checkout/${encodeURIComponent(order.orderId)}`;
          const r = await fetch(`https://api.telegram.org/bot${tgToken}/sendMessage`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ chat_id: tgChat, text, disable_web_page_preview: true }),
          });
          if (r && r.ok) metrics.telegramAlertsSent += 1;
        } catch (_) {}
      }
    }

    const msg = buildRecoveryEmail(order, targetStage);
    if (!emailReady && !dryRun) {
      metrics.skippedEmailUnconfigured += 1;
      continue;
    }

    if (!dryRun) {
      try {
        const resSend = await sendFn.call(mailer, {
          to: email,
          subject: msg.subject,
          text: msg.text,
          html: msg.html,
          direct: true,
          type: 'abandoned_checkout_recovery_stage_' + targetStage,
          orderId: order.orderId,
        });
        if (resSend && resSend.ok === false) {
          metrics.lastError = String(resSend.error || resSend.reason || 'send_failed').slice(0, 160);
          continue;
        }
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

function recordBrowserRecoveryBeacon(payload = {}) {
  const ev = String(payload && payload.event || '').trim().toLowerCase();
  if (ev === 'shown') metrics.zeroSmtpBrowser.shown += 1;
  else if (ev === 'resume_click') metrics.zeroSmtpBrowser.resumeClicks += 1;
  else if (ev === 'paid_open') metrics.zeroSmtpBrowser.paidOpens += 1;
  else return { ok: false, error: 'invalid_event' };
  metrics.zeroSmtpBrowser.lastEventAt = new Date().toISOString();
  return { ok: true, protocol: PROTOCOL, zeroSmtpBrowser: Object.assign({}, metrics.zeroSmtpBrowser) };
}

function getStatus() {
  return {
    ok: true,
    protocol: PROTOCOL,
    zeroSmtpActive: true,
    metrics: Object.assign({}, metrics, { zeroSmtpBrowser: Object.assign({}, metrics.zeroSmtpBrowser) }),
  };
}

module.exports = {
  PROTOCOL,
  loadLatestOrders,
  buildRecoveryEmail,
  recordBrowserRecoveryBeacon,
  runRecoverySweep,
  getStatus,
};
