// commerce/transactional-email.js — Multi-transport transactional email (RO+EN).
// Trimite emailuri la signup, payment_pending, payment_activated, refund, password_reset,
// order_receipt, delivery_artifact.
//
// Transport priority (first one configured wins):
//   1. RESEND_API_KEY                        → POST https://api.resend.com/emails
//   2. BREVO_API_KEY / SENDINBLUE_API_KEY    → POST https://api.brevo.com/v3/smtp/email
//   3. MAILERSEND_API_KEY                    → POST https://api.mailersend.com/v1/email
//   4. SMTP_HOST + SMTP_USER + SMTP_PASS     → nodemailer
//
// HTTPS providers are preferred on Hetzner because outbound SMTP ports (25/465/587)
// are often filtered. They use only Node's built-in `https` module — no extra deps.
//
// Fail-honest contract (2026-07 upgrade):
//   When NO transport is configured, sendTransactional/sendRaw return
//     { ok:false, reason:'email_unconfigured' }
//   The previous shape { ok:true, skipped:'unconfigured' } lied about the outcome
//   (nothing was actually sent) so security-sensitive flows like password reset
//   could not tell whether an email left the box. Callers must treat ok:false
//   as "not delivered" and either surface it, retry with another provider, or
//   log for operator follow-up. NEVER pretend the mail was sent.

const https = require('https');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { getGrowthSecret } = require('../config/shared-growth-env');

let nodemailer;
try { nodemailer = require('nodemailer'); } catch (_) { nodemailer = null; }

function envFrom() {
  // Priority for the From address: explicit SMTP_FROM > RESEND_FROM > OWNER_EMAIL > default.
  return getGrowthSecret('SMTP_FROM') || getGrowthSecret('RESEND_FROM') || process.env.OWNER_EMAIL || 'no-reply@zeusai.pro';
}
function envFromName() {
  return process.env.EMAIL_FROM_NAME || 'ZeusAI';
}
function envReplyTo() {
  return process.env.SMTP_REPLY_TO || process.env.OWNER_EMAIL || 'support@zeusai.pro';
}
function envAppUrl() {
  return (process.env.APP_URL || process.env.PUBLIC_APP_URL || 'https://zeusai.pro').replace(/\/$/, '');
}

let _transporter = null;
function transporter() {
  if (_transporter) return _transporter;
  if (!nodemailer || !process.env.SMTP_HOST || !process.env.SMTP_USER || !process.env.SMTP_PASS) {
    return null;
  }
  _transporter = nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port: Number(process.env.SMTP_PORT || 587),
    secure: String(process.env.SMTP_SECURE || '').toLowerCase() === 'true' || Number(process.env.SMTP_PORT) === 465,
    auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS },
    tls: { rejectUnauthorized: String(process.env.SMTP_REJECT_UNAUTHORIZED || 'true').toLowerCase() !== 'false' }
  });
  return _transporter;
}

// VIRAL-LOOP/1.0 (WP-155): the ONE ARP/1.0 referral block for delivery
// emails. Renders only when the caller (pay-fulfill) passes the buyer's
// minted-or-reused referral code; absent code -> empty strings, so the
// email is byte-identical to the pre-viral-loop template. Terms are the
// canonical ARP/1.0 terms of referral-engine-real.js (20% commission,
// buyer 10% off, manual BTC payouts) — the claim is registered in
// PROMISE/1.0 against that engine.
function referralParts(data) {
  const code = String((data && data.referralCode) || '').trim();
  if (!code) return { text: '', html: '' };
  const link = String((data && data.referralLink) || '')
    || (envAppUrl() + '/?ref=' + encodeURIComponent(code));
  return {
    text:
      '\nShare ZeusAI and earn 20% referral commission (buyer gets 10% off; BTC payouts are manual).\n' +
      'Your referral code: ' + code + '\n' +
      'Your referral link: ' + link + '\n',
    html:
      '<div style="margin:16px 0;padding:12px 16px;border:1px solid #bae6fd;background:#f0f9ff;border-radius:8px;font-size:14px;">' +
        '<b>Share ZeusAI and earn 20%</b> — referral commission on referred orders (buyer gets 10% off; BTC payouts are manual).<br>' +
        'Your referral code: <code>' + escapeHtml(code) + '</code><br>' +
        'Your referral link: <a href="' + escapeHtml(link) + '" style="color:#0369a1;">' + escapeHtml(link) + '</a>' +
      '</div>',
  };
}

const TEMPLATES = {
  welcome: ({ name }) => ({
    subject: 'Welcome to ZeusAI · Bun venit',
    text: `Hi ${name || 'there'},\n\nYour ZeusAI account is live. Manage services at ${envAppUrl()}/account.\n\n— ZeusAI`,
    html: `<p>Hi ${escapeHtml(name || 'there')},</p><p>Your ZeusAI account is live. Manage services at <a href="${envAppUrl()}/account">${envAppUrl()}/account</a>.</p><p>— ZeusAI · Self-custody · BTC-first</p>`
  }),
  payment_pending: ({
    orderId, btcAddress, btcAmount, amount_btc, priceUSD, checkout_url, serviceName,
    paypalApproveHref, nowInvoiceUrl, multiRail,
  }) => {
    const amountBtc = btcAmount || amount_btc || 'pending';
    const safeService = serviceName || 'your service';
    const checkoutUrl = checkout_url || `${envAppUrl()}/checkout/${orderId}`;
    const usdNote = Number(priceUSD) > 0 ? ` ($${Number(priceUSD).toFixed(2)})` : '';
    const hasAlt = !!(paypalApproveHref || nowInvoiceUrl || multiRail);
    const altText = [
      paypalApproveHref ? (`PayPal: ${paypalApproveHref}`) : '',
      nowInvoiceUrl ? (`Card/crypto: ${nowInvoiceUrl}`) : '',
    ].filter(Boolean).join('\n');
    const altHtml = [
      paypalApproveHref
        ? `<p style="margin:8px 0"><a href="${escapeHtml(paypalApproveHref)}" style="background:#0070ba;color:#fff;text-decoration:none;padding:10px 16px;border-radius:8px;display:inline-block;font-weight:600">Pay with PayPal</a></p>`
        : '',
      nowInvoiceUrl
        ? `<p style="margin:8px 0"><a href="${escapeHtml(nowInvoiceUrl)}" style="background:#14132a;color:#fff;text-decoration:none;padding:10px 16px;border-radius:8px;display:inline-block;font-weight:600">Pay with card / crypto</a></p>`
        : '',
    ].join('');
    return {
      subject: `Payment pending · ${safeService} · Order ${orderId}`,
      text:
        `Service: ${safeService}\n` +
        `Order: ${orderId}\n` +
        (hasAlt
          ? (`Choose one payment rail${usdNote}:\n` +
             `- Bitcoin: send exactly ${amountBtc} BTC to ${btcAddress || 'the invoice address'}\n` +
             (altText ? (altText + '\n') : '') +
             `- Or open checkout: ${checkoutUrl}\n`)
          : (`Send exactly ${amountBtc} BTC${usdNote} to ${btcAddress || 'the provided BTC address'}.\n` +
             `Checkout: ${checkoutUrl}\n`)),
      html:
        `<p><b>Service:</b> ${escapeHtml(safeService)}</p>` +
        `<p><b>Order:</b> ${escapeHtml(orderId)}</p>` +
        (hasAlt
          ? (`<p>Choose <b>one</b> payment rail${usdNote}. Do not pay twice.</p>` +
             `<p><b>Bitcoin</b> — send exactly <b>${escapeHtml(String(amountBtc))} BTC</b> to:</p>` +
             `<p><code>${escapeHtml(btcAddress || 'the provided BTC address')}</code></p>` +
             altHtml +
             `<p>Checkout: <a href="${escapeHtml(checkoutUrl)}">${escapeHtml(checkoutUrl)}</a></p>`)
          : (`<p>Send exactly <b>${escapeHtml(String(amountBtc))} BTC</b>${usdNote} to:</p>` +
             `<p><code>${escapeHtml(btcAddress || 'the provided BTC address')}</code></p>` +
             `<p>Checkout: <a href="${escapeHtml(checkoutUrl)}">${escapeHtml(checkoutUrl)}</a></p>`))
    };
  },
  payment_activated: ({ orderId, serviceId }) => ({
    subject: `✅ Activated · ${serviceId}`,
    text: `Payment confirmed. ${serviceId} is active. Visit ${envAppUrl()}/account.`,
    html: `<p>Payment confirmed. <b>${escapeHtml(serviceId)}</b> is active.</p><p>Visit <a href="${envAppUrl()}/account">${envAppUrl()}/account</a> for delivery and API keys.</p>`
  }),
  order_receipt: ({ orderId, serviceId, serviceName, priceUSD, amount_btc, btcAmount, txid, paid_at, paid_via, providerRef, referralCode, referralLink }) => {
    const ref = referralParts({ referralCode, referralLink });
    const svc = serviceName || serviceId || 'your ZeusAI service';
    const btc = amount_btc || btcAmount;
    const usd = Number(priceUSD) > 0 ? '$' + Number(priceUSD).toFixed(2) : null;
    const via = String(paid_via || (txid ? 'btc' : '') || '').toLowerCase();
    const viaLabel = via === 'paypal' ? 'PayPal' : (via === 'nowpayments' || via === 'now' ? 'Card / crypto (NOWPayments)' : (via === 'btc' || via === 'bitcoin' ? 'Bitcoin' : (via || 'payment')));
    const paidLine = paid_at ? ('Paid at: ' + paid_at + '\n') : '';
    const viaLine = via ? ('Paid via: ' + viaLabel + '\n') : '';
    const txLine = txid ? ('BTC txid: ' + txid + '\n') : '';
    const refLine = providerRef && !txid ? ('Provider ref: ' + providerRef + '\n') : '';
    const amountLine = usd ? ('Amount: ' + usd + (btc && (via === 'btc' || !via) ? ' (' + btc + ' BTC)' : '') + '\n') : (btc ? ('Amount: ' + btc + ' BTC\n') : '');
    return {
      subject: 'Receipt · ' + svc + ' · Order ' + orderId,
      text:
        'Thank you for your purchase.\n\n' +
        'Order: ' + orderId + '\n' +
        'Service: ' + svc + '\n' +
        amountLine + viaLine + paidLine + txLine + refLine +
        '\nYour account and any generated artifacts are available at ' + envAppUrl() + '/account.\n' +
        ref.text +
        '\n' +
        (txid ? ('On-chain proof: https://mempool.space/tx/' + txid + '\n\n') : '') +
        '— ZeusAI · Multi-rail settlement · Self-custody BTC primary',
      html:
        '<div style="font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif;max-width:560px;margin:0 auto;padding:24px;color:#0f172a;">' +
          '<h2 style="margin:0 0 12px;font-size:20px;">✅ Receipt · ' + escapeHtml(svc) + '</h2>' +
          '<p style="margin:0 0 12px;">Thank you for your purchase. Your order is confirmed.</p>' +
          '<table style="border-collapse:collapse;font-size:14px;margin:12px 0;">' +
            '<tr><td style="padding:4px 12px 4px 0;color:#475569;">Order</td><td style="padding:4px 0;font-family:ui-monospace,SFMono-Regular,monospace;">' + escapeHtml(orderId || '—') + '</td></tr>' +
            '<tr><td style="padding:4px 12px 4px 0;color:#475569;">Service</td><td style="padding:4px 0;">' + escapeHtml(svc) + '</td></tr>' +
            (usd ? '<tr><td style="padding:4px 12px 4px 0;color:#475569;">Amount</td><td style="padding:4px 0;">' + escapeHtml(usd) + (btc && (via === 'btc' || !via) ? ' <span style="color:#64748b;">(' + escapeHtml(String(btc)) + ' BTC)</span>' : '') + '</td></tr>' : '') +
            (via ? '<tr><td style="padding:4px 12px 4px 0;color:#475569;">Paid via</td><td style="padding:4px 0;">' + escapeHtml(viaLabel) + '</td></tr>' : '') +
            (paid_at ? '<tr><td style="padding:4px 12px 4px 0;color:#475569;">Paid</td><td style="padding:4px 0;">' + escapeHtml(paid_at) + '</td></tr>' : '') +
            (txid ? '<tr><td style="padding:4px 12px 4px 0;color:#475569;">Bitcoin TX</td><td style="padding:4px 0;"><a href="https://mempool.space/tx/' + escapeHtml(txid) + '" style="color:#0369a1;font-family:ui-monospace,SFMono-Regular,monospace;">' + escapeHtml(txid.slice(0, 12)) + '…</a></td></tr>' : '') +
            (providerRef && !txid ? '<tr><td style="padding:4px 12px 4px 0;color:#475569;">Provider ref</td><td style="padding:4px 0;font-family:ui-monospace,SFMono-Regular,monospace;">' + escapeHtml(String(providerRef).slice(0, 48)) + '</td></tr>' : '') +
          '</table>' +
          '<p style="margin:16px 0;"><a href="' + escapeHtml(envAppUrl()) + '/account" style="background:#0ea5e9;color:#fff;text-decoration:none;padding:10px 20px;border-radius:8px;display:inline-block;font-weight:600;">Open your account</a></p>' +
          ref.html +
          '<p style="margin:16px 0 0;font-size:11px;color:#94a3b8;">— ZeusAI · Multi-rail settlement · Self-custody BTC primary</p>' +
        '</div>'
    };
  },
  delivery_artifact: ({ orderId, serviceId, serviceName, artifactCount, deliveryUrl, artifacts, referralCode, referralLink }) => {
    const ref = referralParts({ referralCode, referralLink });
    const svc = serviceName || serviceId || 'your ZeusAI service';
    const url = deliveryUrl || (envAppUrl() + '/account?order=' + encodeURIComponent(orderId || ''));
    const count = Number(artifactCount) || (Array.isArray(artifacts) ? artifacts.length : 0) || 1;
    const list = Array.isArray(artifacts) ? artifacts.slice(0, 12) : [];
    const listText = list.length
      ? '\nIncluded artifacts:\n' + list.map((a) => '  - ' + (a.filename || a.title || a.kind || 'artifact')).join('\n') + '\n'
      : '';
    const listHtml = list.length
      ? '<ul style="margin:8px 0 16px;padding-left:20px;font-size:14px;">' +
          list.map((a) => '<li style="margin:2px 0;">' + escapeHtml(a.filename || a.title || a.kind || 'artifact') + '</li>').join('') +
        '</ul>'
      : '';
    return {
      subject: '📦 Delivery ready · ' + svc,
      text:
        'Your ZeusAI delivery is ready.\n\n' +
        'Order: ' + orderId + '\n' +
        'Service: ' + svc + '\n' +
        'Artifacts: ' + count + '\n' +
        listText +
        '\nDownload / open: ' + url + '\n' +
        ref.text +
        '\nThe link is bound to your account. Keep the order token safe — it is proof of purchase.\n\n' +
        '— ZeusAI · Self-custody · BTC-first',
      html:
        '<div style="font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif;max-width:560px;margin:0 auto;padding:24px;color:#0f172a;">' +
          '<h2 style="margin:0 0 12px;font-size:20px;">📦 Delivery ready · ' + escapeHtml(svc) + '</h2>' +
          '<p style="margin:0 0 12px;">Your delivery package for order <b>' + escapeHtml(orderId || '—') + '</b> is ready.</p>' +
          '<p style="margin:0 0 8px;">Included: <b>' + count + ' artifact' + (count === 1 ? '' : 's') + '</b>.</p>' +
          listHtml +
          '<p style="margin:16px 0;"><a href="' + escapeHtml(url) + '" style="background:#0ea5e9;color:#fff;text-decoration:none;padding:10px 20px;border-radius:8px;display:inline-block;font-weight:600;">Open delivery package</a></p>' +
          ref.html +
          '<p style="margin:16px 0 0;font-size:12px;color:#64748b;">The link is bound to your account. Keep your order token safe — it is proof of purchase.</p>' +
          '<p style="margin:16px 0 0;font-size:11px;color:#94a3b8;">— ZeusAI · Self-custody · BTC-first</p>' +
        '</div>'
    };
  },
  password_reset: ({ resetUrl, expiresInMinutes }) => {
    const url = String(resetUrl || envAppUrl() + '/reset-password');
    const ttl = Number(expiresInMinutes) > 0 ? Number(expiresInMinutes) : 60;
    return {
      subject: 'Reset your ZeusAI password / Resetează parola ZeusAI',
      text:
        'EN — You requested a password reset on ' + envAppUrl() + '.\n' +
        'Open this single-use link (valid ' + ttl + ' minutes):\n\n' + url + '\n\n' +
        'If you did not request this, ignore this email — your account stays safe.\n\n' +
        '— — —\n\n' +
        'RO — Ai cerut resetarea parolei pe ' + envAppUrl() + '.\n' +
        'Deschide acest link unic (valabil ' + ttl + ' de minute):\n\n' + url + '\n\n' +
        'Dacă nu tu ai cerut asta, ignoră emailul — contul rămâne în siguranță.\n\n' +
        '— ZeusAI · Self-custody · BTC-first',
      html:
        '<div style="font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif;max-width:560px;margin:0 auto;padding:24px;color:#0f172a;">' +
          '<h2 style="margin:0 0 12px;font-size:20px;">Reset your ZeusAI password</h2>' +
          '<p style="margin:0 0 16px;line-height:1.5;">You requested a password reset on <a href="' + escapeHtml(envAppUrl()) + '">' + escapeHtml(envAppUrl()) + '</a>. Click the button below to choose a new password. The link is single-use and valid for <b>' + ttl + ' minutes</b>.</p>' +
          '<p style="text-align:center;margin:24px 0;"><a href="' + escapeHtml(url) + '" style="background:#0ea5e9;color:#fff;text-decoration:none;padding:12px 24px;border-radius:8px;display:inline-block;font-weight:600;">Reset password / Resetează parola</a></p>' +
          '<p style="margin:0 0 8px;font-size:12px;color:#475569;">Or copy this link into your browser:</p>' +
          '<p style="margin:0 0 24px;font-size:12px;word-break:break-all;"><a href="' + escapeHtml(url) + '" style="color:#0369a1;">' + escapeHtml(url) + '</a></p>' +
          '<hr style="border:none;border-top:1px solid #e2e8f0;margin:24px 0;">' +
          '<p style="margin:0 0 8px;line-height:1.5;"><b>RO</b> — Ai cerut resetarea parolei pe ZeusAI. Apasă butonul de mai sus pentru a alege o parolă nouă. Linkul este de unică folosință și e valabil <b>' + ttl + ' de minute</b>.</p>' +
          '<p style="margin:16px 0 0;font-size:12px;color:#64748b;">If you did not request this, ignore this email — your account stays safe. / Dacă nu tu ai cerut asta, ignoră emailul — contul rămâne în siguranță.</p>' +
          '<p style="margin:24px 0 0;font-size:11px;color:#94a3b8;">— ZeusAI · Self-custody · BTC-first</p>' +
        '</div>'
    };
  }
};

function escapeHtml(s) { return String(s || '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]); }

// ─── HTTPS-based providers (no extra deps; use Node core `https`) ─────────────
const MAX_RESPONSE_BYTES = 64 * 1024; // hard cap to bound memory on hostile responses

function fmtHttpError(r) {
  const detail = r.error || (r.body && r.body.message) || r.raw || '';
  return 'http ' + r.status + ' ' + String(detail).slice(0, 200);
}

let _deps = {};
function _setDeps(deps) { _deps = deps || {}; }

function httpsJson(args) {
  if (typeof _deps.httpsJson === 'function') return _deps.httpsJson(args);
  return _httpsJsonReal(args);
}

function _httpsJsonReal({ host, path, headers, body, timeoutMs }) {
  return new Promise((resolve) => {
    const data = body ? Buffer.from(JSON.stringify(body)) : null;
    const opts = {
      method: 'POST',
      host,
      path,
      headers: Object.assign({
        'Content-Type': 'application/json',
        'Accept': 'application/json',
        'Content-Length': data ? data.length : 0,
        'User-Agent': 'ZeusAI-Mailer/1.0'
      }, headers || {})
    };
    let settled = false;
    const settle = (v) => { if (!settled) { settled = true; resolve(v); } };

    const req = https.request(opts, (resp) => {
      const chunks = [];
      let total = 0;
      let truncated = false;
      const finish = () => {
        const status = resp.statusCode || 0;
        const raw = Buffer.concat(chunks).toString('utf8');
        let json = null; try { json = raw ? JSON.parse(raw) : null; } catch (_) { /* keep raw */ }
        settle({ ok: status >= 200 && status < 300, status, body: json, raw });
      };
      resp.on('data', (c) => {
        if (truncated) return;
        const remaining = MAX_RESPONSE_BYTES - total;
        if (remaining <= 0) {
          truncated = true;
          try { resp.destroy(); } catch (_) { /* already ending */ }
          return;
        }
        if (c.length > remaining) {
          chunks.push(c.slice(0, remaining));
          total += remaining;
          truncated = true;
          try { resp.destroy(); } catch (_) { /* already ending */ }
        } else {
          chunks.push(c);
          total += c.length;
        }
      });
      resp.on('end', finish);
      // resp.destroy() (oversize trim) emits 'error' before 'end'; reuse `finish`
      // and rely on the `settled` guard to avoid double-resolving.
      resp.on('error', finish);
    });
    req.on('error', (e) => settle({ ok: false, status: 0, error: e.message }));
    req.setTimeout(Number(timeoutMs || 10000), () => {
      // req.destroy(Error) triggers the 'error' listener above; the try/catch is
      // defensive in case the socket is already torn down by the host.
      try { req.destroy(new Error('timeout')); } catch (_) { /* socket already gone */ }
    });
    if (data) req.write(data);
    req.end();
  });
}

function envResendFrom() {
  const explicit = getGrowthSecret('RESEND_FROM');
  if (explicit) return explicit;
  const fallback = envFrom();
  if (/@(yahoo|gmail|hotmail|outlook|live|icloud)\./i.test(fallback)) return 'no-reply@zeusai.pro';
  return fallback || 'no-reply@zeusai.pro';
}


// ─── Resend free-tier quota guard ────────────────────────────────────────────
// Owner decision: stay on Resend free tier. The daily quota is reserved for
// client transactional email (paid reports, receipts, account mail).
// Outreach/marketing NEVER goes through Resend (route: Gmail/outside Resend).
// Non-transactional mail (owner/autonomous notifications, recovery nudges)
// is deferred once usage reaches limit-reserve. Transactional mail that
// cannot send today is persisted to a retry queue — never silently dropped.
const TRANSACTIONAL_TEMPLATES = new Set([
  'welcome', 'payment_pending', 'payment_activated', 'order_receipt',
  'delivery_artifact', 'password_reset',
]);
const OUTREACH_RE = /outreach|cold|marketing|campaign|prospect|lead[_-]?hunter|sales[_-]?closer/i;
const TRANSACTIONAL_RE = /receipt|delivery|password|payment|order|account|welcome|verify|opt[_-]?in[_-]?audit|audit[_-]?report/i;

function classifyEmail({ category, type, template } = {}) {
  const c = String(category || '').toLowerCase();
  if (c === 'transactional') return 'transactional';
  if (c === 'outreach' || c === 'marketing') return 'outreach';
  if (c === 'non_transactional' || c === 'owner_alert' || c === 'autonomous') return 'non_transactional';
  if (template && TRANSACTIONAL_TEMPLATES.has(template)) return 'transactional';
  const t = String(type || '');
  if (OUTREACH_RE.test(t)) return 'outreach';
  if (TRANSACTIONAL_RE.test(t)) return 'transactional';
  return 'non_transactional';
}

function _quotaDir() {
  return process.env.ZEUS_EMAIL_STATE_DIR
    || (process.env.ZEUS_STATE_DIR ? path.join(process.env.ZEUS_STATE_DIR, 'email') : null)
    || (process.env.SNM_STATE_DIR ? path.join(process.env.SNM_STATE_DIR, 'email') : null)
    || path.join(__dirname, '..', '..', 'data', 'email');
}
function _quotaFile() { return path.join(_quotaDir(), 'resend-quota.json'); }
function _queueFile() { return path.join(_quotaDir(), 'resend-retry-queue.json'); }
function _todayUtc() { return new Date().toISOString().slice(0, 10); }
function resendDailyLimit() {
  const n = Number(process.env.RESEND_DAILY_LIMIT);
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : 100; // free tier daily cap
}
function resendTransactionalReserve() {
  const n = Number(process.env.RESEND_TRANSACTIONAL_RESERVE);
  const reserve = Number.isFinite(n) && n >= 0 ? Math.floor(n) : 30;
  return Math.min(reserve, resendDailyLimit());
}
function _readJson(file, fallback) {
  try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch (_) { return fallback; }
}
function _writeJson0600(file, value) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const tmp = file + '.tmp-' + process.pid;
  fs.writeFileSync(tmp, JSON.stringify(value, null, 2), { mode: 0o600 });
  fs.renameSync(tmp, file);
}
// Cross-process lock: PM2 runs backend + site cluster + phoenix against the
// same quota file. Check-then-send-then-record raced: parallel senders all
// passed the block check and read-modify-write lost increments, so real
// Resend usage ran to 200% of the free daily cap while local state lagged.
// Reserve (increment) BEFORE the API call, under an atomic mkdir lock.
async function _withQuotaLock(fn) {
  const dir = _quotaDir();
  await fs.promises.mkdir(dir, { recursive: true });
  const lock = path.join(dir, 'resend-quota.lock');
  const deadline = Date.now() + 5000;
  for (;;) {
    try {
      await fs.promises.mkdir(lock);
      break;
    } catch (e) {
      if (!e || e.code !== 'EEXIST') throw e;
      try {
        const st = await fs.promises.stat(lock);
        if (Date.now() - st.mtimeMs > 30000) {
          await fs.promises.rmdir(lock);
          continue;
        }
      } catch (_) {}
      if (Date.now() > deadline) throw new Error('resend_quota_lock_timeout');
      await new Promise((resolve) => setTimeout(resolve, 15));
    }
  }
  try { return await fn(); } finally { try { await fs.promises.rmdir(lock); } catch (_) {} }
}
function _quotaState() {
  const st = _readJson(_quotaFile(), null);
  if (!st || st.day !== _todayUtc()) {
    return { day: _todayUtc(), used: 0, byCategory: {}, alertedThresholds: [] };
  }
  st.byCategory = st.byCategory || {};
  st.alertedThresholds = st.alertedThresholds || [];
  return st;
}
function resendQuotaStatus() {
  const st = _quotaState();
  const limit = resendDailyLimit();
  const reserve = resendTransactionalReserve();
  return {
    day: st.day, used: st.used, limit, reserve,
    remaining: Math.max(0, limit - st.used),
    nonTransactionalRemaining: Math.max(0, limit - reserve - st.used),
    byCategory: st.byCategory,
    queued: _readQueue().length,
  };
}
function _alertOwnerQuota(threshold, status) {
  const msg = 'Resend daily quota ' + threshold + '% reached: '
    + status.used + '/' + status.limit + ' used, reserve=' + status.reserve
    + ', queued=' + status.queued + '. Transactional mail has priority; '
    + 'outreach stays outside Resend.';
  console.warn('[resend-quota] ' + msg);
  try {
    if (typeof _deps.alertOwner === 'function') { _deps.alertOwner(msg); return; }
    const zac = require('../../backend/modules/zacAlertChannel');
    if (zac && typeof zac.notifyAlert === 'function') {
      Promise.resolve(zac.notifyAlert({ kind: 'resend_quota_' + threshold, error: msg })).catch(() => {});
    }
  } catch (_) { /* alerting is best-effort; quota state is persisted */ }
}
function _reserveResendSend(category) {
  return _withQuotaLock(() => {
    const block = _resendQuotaBlock(category);
    if (block) return { block };
    const st = _quotaState();
    st.used += 1;
    st.byCategory[category] = (st.byCategory[category] || 0) + 1;
    const limit = resendDailyLimit();
    const pct = Math.floor((st.used / limit) * 100);
    const crossed = [70, 90, 100].filter((t) => pct >= t && !st.alertedThresholds.includes(t));
    st.alertedThresholds.push(...crossed);
    _writeJson0600(_quotaFile(), st);
    return { crossed };
  });
}
function _afterReserve(crossed) {
  if (!crossed || !crossed.length) return;
  const status = resendQuotaStatus();
  for (const t of crossed) _alertOwnerQuota(t, status);
}
// Provider is truth: a 429/daily-quota error means local state undercounted
// (another process/key consumer). Sync local used to the limit so every
// later sender defers instead of hammering Resend and inflating usage.
async function _markResendExhausted() {
  try {
    await _withQuotaLock(() => {
      const st = _quotaState();
      st.used = Math.max(st.used, resendDailyLimit());
      if (!st.alertedThresholds.includes(100)) st.alertedThresholds.push(100);
      _writeJson0600(_quotaFile(), st);
    });
  } catch (e) { console.warn('[resend-quota] exhaust sync failed:', e && e.message); }
}
function _readQueue() {
  const q = _readJson(_queueFile(), []);
  return Array.isArray(q) ? q : [];
}
const NON_TX_QUEUE_TTL_MS = 24 * 60 * 60 * 1000;
const NON_TX_QUEUE_MAX_ATTEMPTS = 3;
const TX_QUEUE_MAX_ATTEMPTS = 12;
const NON_TX_QUEUE_MAX_ITEMS = 50;
const QUEUE_MAX_ITEMS = 500;

function _pruneQueue(q, nowMs = Date.now()) {
  const tx = [];
  const nonTx = [];
  for (const item of Array.isArray(q) ? q : []) {
    if (!item || typeof item !== 'object') continue;
    const cat = classifyEmail(item);
    const attempts = Number(item.attempts || 0);
    if (cat === 'transactional') {
      if (attempts < TX_QUEUE_MAX_ATTEMPTS) tx.push(item);
      continue;
    }
    const qMs = Date.parse(item.queuedAt || '');
    const expired = Number.isFinite(qMs) && (nowMs - qMs) > NON_TX_QUEUE_TTL_MS;
    if (!expired && attempts < NON_TX_QUEUE_MAX_ATTEMPTS) {
      nonTx.push(item);
    }
  }
  const boundedNonTx = nonTx.slice(-NON_TX_QUEUE_MAX_ITEMS);
  const combined = [...tx, ...boundedNonTx];
  return combined.length > QUEUE_MAX_ITEMS
    ? [...tx.slice(-(QUEUE_MAX_ITEMS - boundedNonTx.length)), ...boundedNonTx]
    : combined;
}
function _enqueueRetry(entry) {
  return _withQuotaLock(() => {
    const q = _pruneQueue(_readQueue());
    const key = [entry.category, String(entry.to || '').toLowerCase(), String(entry.subject || '')].join('|');
    const dup = q.find((i) => [i.category, String(i.to || '').toLowerCase(), String(i.subject || '')].join('|') === key);
    if (dup) return dup;
    const item = {
      id: crypto.randomUUID ? crypto.randomUUID() : String(Date.now()) + '-' + Math.random(),
      queuedAt: new Date().toISOString(),
      attempts: 0,
      ...entry,
    };
    q.push(item);
    _writeJson0600(_queueFile(), _pruneQueue(q));
    return item;
  });
}
// Returns null when Resend may be used, otherwise a quota-block descriptor.
function _resendQuotaBlock(category) {
  if (category === 'outreach') {
    return { reason: 'outreach_not_via_resend', route: 'gmail' };
  }
  const st = _quotaState();
  const limit = resendDailyLimit();
  if (category === 'transactional') {
    if (st.used >= limit) return { reason: 'resend_daily_quota_exhausted', used: st.used, limit };
    return null;
  }
  if (st.used >= limit - resendTransactionalReserve()) {
    return { reason: 'resend_quota_reserved_for_transactional', used: st.used, limit, reserve: resendTransactionalReserve() };
  }
  return null;
}
let _drainingQueue = false;
async function processEmailRetryQueue() {
  if (_drainingQueue) return { ok: true, skipped: 'already_draining' };
  const raw = _readQueue();
  if (!raw.length) return { ok: true, sent: 0, remaining: 0, pruned: 0 };
  const q = _pruneQueue(raw);
  const pruned = Math.max(0, raw.length - q.length);
  if (!q.length) {
    _writeJson0600(_queueFile(), []);
    return { ok: true, sent: 0, remaining: 0, pruned };
  }
  _drainingQueue = true;
  let sent = 0;
  const keep = [];
  try {
    const ordered = [...q].sort((a, b) => (classifyEmail(b) === 'transactional') - (classifyEmail(a) === 'transactional'));
    let attempted = 0;
    for (const item of ordered) {
      if (attempted >= 10) { keep.push(item); continue; }
      const category = classifyEmail(item);
      if (_resendQuotaBlock(category) && configuredProviders().length <= 1) {
        keep.push(item); continue;
      }
      attempted += 1;
      const r = await _cascadeSend(item, category, { fromQueue: true });
      if (r && r.ok) { sent += 1; continue; }
      keep.push({ ...item, attempts: (item.attempts || 0) + 1, lastError: (r && (r.error || r.reason)) || 'send_failed' });
    }
    _writeJson0600(_queueFile(), _pruneQueue(keep));
  } finally { _drainingQueue = false; }
  return { ok: true, sent, remaining: _pruneQueue(keep).length, pruned };
}

async function sendViaResend({ to, subject, text, html, headers, category }) {
  const apiKey = getGrowthSecret('RESEND_API_KEY');
  if (!apiKey) return null;
  const cat = category || 'non_transactional';
  let reservation;
  try { reservation = await _reserveResendSend(cat); } catch (e) {
    return { ok: false, provider: 'resend', quotaBlocked: true, reason: 'resend_quota_lock_timeout', error: e && e.message };
  }
  if (reservation.block) return { ok: false, provider: 'resend', quotaBlocked: true, ...reservation.block };
  _afterReserve(reservation.crossed);
  const fromAddr = envResendFrom();
  const fromName = envFromName();
  const from = fromName ? (fromName + ' <' + fromAddr + '>') : fromAddr;
  const payload = { from, to: [to], subject, text, html, reply_to: envReplyTo() };
  if (headers && typeof headers === 'object' && Object.keys(headers).length > 0) {
    payload.headers = headers;
  }
  const r = await httpsJson({
    host: 'api.resend.com',
    path: '/emails',
    headers: { 'Authorization': 'Bearer ' + apiKey },
    body: payload
  });
  if (r.ok) {
    return { ok: true, provider: 'resend', messageId: r.body && r.body.id };
  }
  const error = fmtHttpError(r);
  if (r.status === 429 || /quota|rate.?limit|too many/i.test(error)) {
    await _markResendExhausted();
    return { ok: false, provider: 'resend', quotaBlocked: true, reason: 'resend_daily_quota_exhausted', error };
  }
  return { ok: false, provider: 'resend', error };
}

async function sendViaBrevo({ to, subject, text, html, headers }) {
  // Brevo was formerly named Sendinblue; the SENDINBLUE_API_KEY env var is
  // still widely used in existing deployments, so accept both names.
  const apiKey = getGrowthSecret('BREVO_API_KEY') || getGrowthSecret('SENDINBLUE_API_KEY');
  if (!apiKey) return null;
  const fromAddr = envFrom();
  const fromName = envFromName();
  const payload = {
    sender: { email: fromAddr, name: fromName },
    to: [{ email: to }],
    replyTo: { email: envReplyTo() },
    subject, textContent: text, htmlContent: html
  };
  if (headers && typeof headers === 'object' && Object.keys(headers).length > 0) {
    payload.headers = headers;
  }
  const r = await httpsJson({
    host: 'api.brevo.com',
    path: '/v3/smtp/email',
    headers: { 'api-key': apiKey },
    body: payload
  });
  if (r.ok) return { ok: true, provider: 'brevo', messageId: r.body && r.body.messageId };
  return { ok: false, provider: 'brevo', error: fmtHttpError(r) };
}

async function sendViaMailerSend({ to, subject, text, html }) {
  const apiKey = getGrowthSecret('MAILERSEND_API_KEY');
  if (!apiKey) return null;
  const fromAddr = envFrom();
  const fromName = envFromName();
  const r = await httpsJson({
    host: 'api.mailersend.com',
    path: '/v1/email',
    headers: { 'Authorization': 'Bearer ' + apiKey },
    body: {
      from: { email: fromAddr, name: fromName },
      to: [{ email: to }],
      reply_to: { email: envReplyTo() },
      subject, text, html
    }
  });
  if (r.ok) return { ok: true, provider: 'mailersend', messageId: (r.body && r.body.message_id) || null };
  return { ok: false, provider: 'mailersend', error: fmtHttpError(r) };
}

async function sendViaSmtp({ to, subject, text, html, headers }) {
  const tx = transporter();
  if (!tx) return null;
  try {
    const fromAddr = envFrom();
    const fromName = envFromName();
    const from = fromName ? (fromName + ' <' + fromAddr + '>') : fromAddr;
    const mailOpts = { from, to, replyTo: envReplyTo(), subject, text, html };
    if (headers && typeof headers === 'object' && Object.keys(headers).length > 0) {
      mailOpts.headers = headers;
    }
    const info = await tx.sendMail(mailOpts);
    return { ok: true, provider: 'smtp', messageId: info && info.messageId };
  } catch (e) {
    return { ok: false, provider: 'smtp', error: e.message };
  }
}

function _realSecret(value) {
  const v = String(value || '').trim();
  if (!v || v.length < 8) return false;
  if (/^your_|^changeme$|^placeholder|^skip$|^xxx|^TODO/i.test(v)) return false;
  return true;
}

function configuredProviders() {
  const out = [];
  if (_realSecret(getGrowthSecret('RESEND_API_KEY'))) out.push('resend');
  if (_realSecret(getGrowthSecret('BREVO_API_KEY')) || _realSecret(getGrowthSecret('SENDINBLUE_API_KEY'))) out.push('brevo');
  if (_realSecret(getGrowthSecret('MAILERSEND_API_KEY'))) out.push('mailersend');
  if (nodemailer && _realSecret(process.env.SMTP_HOST) && _realSecret(process.env.SMTP_USER) && _realSecret(getGrowthSecret('SMTP_PASS'))) out.push('smtp');
  return out;
}

// Public helper — true when at least one transport (HTTPS or SMTP) is
// configured. Used by activation-readiness checks and by callers that want
// to short-circuit ("send if we can, otherwise skip cleanly").
function isConfigured() {
  return configuredProviders().length > 0;
}

async function _routeSnm(fields) {
  try {
    const bridge = require('../../modules/notificationMesh/bridge');
    return await bridge.deliverMail(fields);
  } catch (err) {
    console.warn('[mail] snm unavailable:', err && err.message);
    return null;
  }
}

async function sendTransactional({ to, template, data, direct, type, userId, orderId }) {
  if (!to) return { ok: false, error: 'missing_to' };
  const tpl = TEMPLATES[template];
  if (!tpl) return { ok: false, error: 'unknown_template' };
  const { subject, text, html } = tpl(data || {});
  const providers = configuredProviders();
  let meshMiss = null;
  // When a real inbox provider (Resend/Brevo/MailerSend/SMTP) is armed, deliver to the buyer's real email inbox first
  // so Nostr/SNM never intercepts receipts, password resets, or abandoned-cart recovery before Resend runs.
  if (direct !== true && providers.length === 0) {
    const via = await _routeSnm({
      to,
      subject,
      text,
      html,
      type: type || template,
      userId: userId || (data && data.userId) || to,
      orderId: orderId || (data && data.orderId) || null,
      private: template === 'password_reset' || template === 'delivery_artifact' || (data && data.private === true),
    });
    if (via && via.ok) return via;
    if (via && via.ok === false) meshMiss = via;
  }
  if (providers.length === 0) {
    if (meshMiss) return meshMiss;
    return { ok: false, reason: 'email_unconfigured', skipped: 'unconfigured' };
  }

  processEmailRetryQueue().catch(() => {});
  return _cascadeSend({ to, subject, text, html }, 'transactional');
}

// Provider cascade with Resend quota guard. On quota block, other providers
// are tried first; if none can send, the message is persisted to the retry
// queue (transactional and deferred non-transactional alike) instead of
// being silently dropped. Outreach blocked from Resend is NOT queued for
// Resend — it must go via Gmail/outside Resend.
async function _cascadeSend(fields, category, opts = {}) {
  const order = [sendViaResend, sendViaBrevo, sendViaMailerSend, sendViaSmtp];
  const errors = [];
  let quotaBlock = null;
  for (const fn of order) {
    const r = await fn({ ...fields, category });
    if (r === null) continue; // not configured
    if (r.ok) return { ...r, category };
    if (r.quotaBlocked) { quotaBlock = r; continue; }
    errors.push(r.provider + ': ' + (r.error || 'unknown'));
  }
  if (quotaBlock && category !== 'outreach' && !opts.fromQueue) {
    try {
      const item = await _enqueueRetry({ ...fields, category, reason: quotaBlock.reason });
      return {
        ok: false, queued: true, deferred: category !== 'transactional',
        reason: quotaBlock.reason, queueId: item.id, category,
        quota: resendQuotaStatus(),
      };
    } catch (e) {
      return { ok: false, queued: false, reason: 'retry_queue_persist_failed', error: e && e.message, category };
    }
  }
  if (quotaBlock) {
    return { ok: false, reason: quotaBlock.reason, route: quotaBlock.route || null, category, quota: resendQuotaStatus() };
  }
  return { ok: false, error: errors.join(' | ') || 'all_providers_failed', category };
}

// sendRaw — send an ad-hoc subject/text/html (no template) via the same
// provider cascade. Used by owner alerts (new lead, funnel drop-off).
// Returns { ok:false, reason:'email_unconfigured' } when no transport is
// available (fail-honest — nothing was actually sent).
async function sendRaw({ to, subject, text, html, headers, direct, type, category, userId, orderId, private: isPrivate }) {
  if (!to) return { ok: false, error: 'missing_to' };
  const providers = configuredProviders();
  if (direct !== true && providers.length === 0) {
    const via = await _routeSnm({
      to,
      subject: subject || '(no subject)',
      text: text || '',
      html: html || '',
      type: type || 'email',
      userId: userId || to,
      orderId: orderId || null,
      private: isPrivate === true,
    });
    if (via && via.ok) return via;
    // A mesh miss is not an email. Continue to Resend, Brevo, MailerSend, then SMTP.
  }
  if (providers.length === 0) {
    return { ok: false, reason: 'email_unconfigured', skipped: 'unconfigured' };
  }
  const cat = classifyEmail({ category, type });
  // Opportunistically drain yesterday's deferred queue when quota allows.
  if (cat === 'transactional') processEmailRetryQueue().catch(() => {});
  return _cascadeSend(
    { to, subject: subject || '(no subject)', text: text || '', html: html || null, headers: headers || null },
    cat,
  );
}

module.exports = { sendTransactional, sendRaw, sendEmail: sendRaw, TEMPLATES, configuredProviders, isConfigured, classifyEmail, resendQuotaStatus, processEmailRetryQueue, _setDeps };
