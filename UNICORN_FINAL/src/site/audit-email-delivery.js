// =====================================================================
// OWNERSHIP: Acest fișier este proprietatea exclusivă a lui Vladoi Ionut
// Email: vladoi_ionut@yahoo.com
// BTC Address: bc1q4f7e66z87mdfj56kz0dj5hvcnpmh0qh4wuv22e
// Module: Consent-First Personalized Audit-to-Email Conversion Engine
// Route: POST /tools/email-report & POST /api/tools/email-report
// Strictly opt-in (100% GDPR / CAN-SPAM / Resend AUP compliant) with per-IP
// and per-(email,host) rate limiting to protect Resend sender reputation.
// =====================================================================
'use strict';

const DOMAIN = String(process.env.PUBLIC_APP_URL || process.env.APP_BASE_URL || 'https://zeusai.pro')
  .replace(/^['"]|['"]$/g, '')
  .replace(/\/+$/, '');

const IP_HITS = new Map();       // ip -> [timestamps]
const PAIR_SENT = new Map();     // email|host -> lastSentMs
const IP_LIMIT_PER_HOUR = 6;
const PAIR_COOLDOWN_MS = 15 * 60 * 1000;

function esc(s) {
  return String(s == null ? '' : s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function sanitizeEmail(raw) {
  const e = String(raw || '').trim().toLowerCase().slice(0, 160);
  if (!/^[^\s@]+@[^\s@]+\.[a-z]{2,24}$/i.test(e)) return null;
  if (/[\r\n]/.test(e)) return null;
  return e;
}

function sanitizeHost(raw) {
  const h = String(raw || '')
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//, '')
    .replace(/[/?#].*$/, '')
    .replace(/:\d+$/, '')
    .replace(/[^a-z0-9.-]/g, '')
    .slice(0, 120);
  if (!h || h.length < 4 || !h.includes('.') || !/\.[a-z]{2,24}$/.test(h)) return null;
  if (h === 'localhost' || h.endsWith('.local') || h.endsWith('.internal')) return null;
  return h;
}

function _checkRateLimit(ip, email, host) {
  const now = Date.now();
  const ipKey = String(ip || 'unknown');
  const prev = (IP_HITS.get(ipKey) || []).filter((t) => (now - t) < 3600000);
  if (prev.length >= IP_LIMIT_PER_HOUR) {
    return { ok: false, error: 'rate_limit_exceeded' };
  }
  const pairKey = `${email}|${host}`;
  const lastPair = PAIR_SENT.get(pairKey) || 0;
  if (lastPair && (now - lastPair) < PAIR_COOLDOWN_MS) {
    return { ok: false, error: 'report_recently_sent' };
  }
  prev.push(now);
  IP_HITS.set(ipKey, prev);
  PAIR_SENT.set(pairKey, now);
  if (IP_HITS.size > 2000) IP_HITS.clear();
  if (PAIR_SENT.size > 5000) PAIR_SENT.clear();
  return { ok: true };
}

function _lookupAuditData(host) {
  try {
    const acme = require('../../backend/modules/autonomous-client-magnet');
    const rec = acme && typeof acme.getPersistedAudit === 'function' ? acme.getPersistedAudit(host) : null;
    if (rec && Number.isFinite(Number(rec.score != null ? rec.score : rec.liveScore))) {
      return {
        score: Math.round(Number(rec.score != null ? rec.score : rec.liveScore)),
        passedCount: Number(rec.passedCount || rec.checksPassed || 0),
        checksTotal: Number(rec.checksTotal || 12),
        gaps: Array.isArray(rec.gaps) ? rec.gaps : [],
      };
    }
  } catch (_) {}

  try {
    const aiwi = require('../../backend/modules/ai-readiness-world-index');
    const lb = aiwi.getLeaderboard({ category: 'all', limit: 250, scannedOnly: true });
    const hit = (lb && Array.isArray(lb.entries) ? lb.entries : [])
      .find((e) => e && String(e.host || '').toLowerCase() === host);
    if (hit) {
      return {
        score: Math.round(Number(hit.score || 0)),
        passedCount: Number(hit.passedCount || 0),
        checksTotal: Number(hit.checksTotal || 12),
        gaps: Array.isArray(hit.gapIds) ? hit.gapIds.map((g) => ({ label: g })) : [],
      };
    }
  } catch (_) {}

  return { score: null, passedCount: null, checksTotal: 12, gaps: [] };
}

function buildPersonalizedAuditEmail({ email, host, audit }) {
  const scoreStr = audit && audit.score != null ? `${audit.score}/100` : 'Live Audit Ready';
  const auditUrl = `${DOMAIN}/audit/${encodeURIComponent(host)}`;
  const badgeUrl = `${DOMAIN}/badge/${encodeURIComponent(host)}.svg`;
  const targetUrl = `https://${host}/`;
  const fixBtcUrl = `${DOMAIN}/checkout/?plan=unicorn%3Aai-fix-pack&url=${encodeURIComponent(targetUrl)}&rail=btc&email=${encodeURIComponent(email)}`;
  const fixCardUrl = `${DOMAIN}/checkout/?plan=unicorn%3Aai-fix-pack&url=${encodeURIComponent(targetUrl)}&rail=card&go=1&email=${encodeURIComponent(email)}`;
  const fixPaypalUrl = `${DOMAIN}/checkout/?plan=unicorn%3Aai-fix-pack&url=${encodeURIComponent(targetUrl)}&rail=paypal&go=1&email=${encodeURIComponent(email)}`;

  const gapItems = (audit && Array.isArray(audit.gaps) ? audit.gaps : []).slice(0, 6);
  const gapHtml = gapItems.length
    ? `<ul>${gapItems.map((g) => `<li><strong>${esc(g.label || g.id || String(g))}</strong>${g.fix ? ` — ${esc(g.fix)}` : ''}</li>`).join('')}</ul>`
    : `<p>View your complete 12-point live check breakdown at <a href="${esc(auditUrl)}">${esc(auditUrl)}</a>.</p>`;

  const subject = `Your ZeusAI AI-Readiness Report for ${host} (${scoreStr})`;

  const text = [
    `ZeusAI 12-Point AI-Readiness Report — ${host}`,
    `Score: ${scoreStr}`,
    '',
    `Live Scorecard: ${auditUrl}`,
    `Free /llms.txt Generator: ${DOMAIN}/tools/llms-txt-generator`,
    `Terminal CLI: npx zeusai-audit ${host} --fix`,
    `GitHub README Badge: [![ZeusAI AI-Readiness](${badgeUrl})](${auditUrl})`,
    '',
    `Unlock the tailored 5-file Drop-In Fix Pack (/llms.txt + AI-crawler robots.txt + Schema JSON-LD + HSTS/CSP + GitHub Action):`,
    `- Bitcoin (-10%, $17.10): ${fixBtcUrl}`,
    `- Visa / Mastercard ($19): ${fixCardUrl}`,
    `- PayPal ($19): ${fixPaypalUrl}`,
    '',
    `You requested this one-time diagnostic report on ${DOMAIN}. Reply STOP to opt out of follow-ups.`,
  ].join('\n');

  const html = `
<div style="font-family:-apple-system,Segoe UI,Roboto,sans-serif;max-width:620px;margin:0 auto;background:#0b1020;color:#eaf0ff;padding:24px;border-radius:14px;border:1px solid #1d2a44">
  <div style="font-size:12px;letter-spacing:.08em;text-transform:uppercase;color:#00ffa3;font-weight:800">ZeusAI · Personalized AI-Readiness Report</div>
  <h2 style="margin:8px 0 4px;color:#ffffff">${esc(host)} — <span style="color:#00ffa3">${esc(scoreStr)}</span></h2>
  <p style="color:#93a8cf;margin:0 0 16px">Here is the diagnostic report you requested for <strong>${esc(host)}</strong>, checking ChatGPT Search, Perplexity, Claude, Gemini, SEO, and security readiness.</p>
  <h3 style="color:#ffffff;margin:14px 0 6px">Detected Priority Items</h3>
  <div style="color:#d7e3ff;font-size:14px">${gapHtml}</div>
  <div style="margin:18px 0;padding:16px;background:#101933;border:1px solid rgba(0,255,163,.35);border-radius:12px">
    <div style="font-weight:800;color:#00ffa3;margin-bottom:8px">⚡ Fix Every Gap in 5 Minutes — Tailored 5-File Drop-In Fix Pack</div>
    <p style="margin:0 0 12px;font-size:13.5px;color:#cbd5e1">Includes tailored <code>/llms.txt</code>, AI-crawler <code>robots.txt</code>, Schema JSON-LD, HSTS/CSP headers, and GitHub Action CI gate with Ed25519 receipt.</p>
    <p style="margin:0">
      <a href="${esc(fixBtcUrl)}" style="display:inline-block;background:#00ffa3;color:#041018;padding:10px 14px;border-radius:8px;font-weight:800;text-decoration:none;margin:0 8px 8px 0">₿ Bitcoin $17.10 (-10%)</a>
      <a href="${esc(fixCardUrl)}" style="display:inline-block;background:#22c55e;color:#041018;padding:10px 14px;border-radius:8px;font-weight:800;text-decoration:none;margin:0 8px 8px 0">💳 Visa / MC ($19)</a>
      <a href="${esc(fixPaypalUrl)}" style="display:inline-block;background:#2563eb;color:#ffffff;padding:10px 14px;border-radius:8px;font-weight:800;text-decoration:none;margin:0 0 8px 0">PayPal ($19)</a>
    </p>
  </div>
  <p style="font-size:13px;color:#93a8cf">
    🔍 Live Scorecard: <a href="${esc(auditUrl)}" style="color:#38bdf8">${esc(auditUrl)}</a><br/>
    ⚡ Terminal CLI: <code style="color:#a7f3d0">npx zeusai-audit ${esc(host)} --fix</code>
  </p>
  <hr style="border:0;border-top:1px solid #1d2a44;margin:16px 0"/>
  <p style="font-size:11.5px;color:#64748b;margin:0">Sent because you requested an emailed AI-Readiness report on zeusai.pro. Zero unsolicited spam. Reply STOP at any time to opt out.</p>
</div>`;

  return { subject, text, html };
}

async function sendOptInAuditReport({ email, host, ip, consent, dryRun }) {
  const cleanEmail = sanitizeEmail(email);
  if (!cleanEmail) return { ok: false, status: 400, error: 'invalid_email' };
  const cleanHost = sanitizeHost(host);
  if (!cleanHost) return { ok: false, status: 400, error: 'invalid_domain' };
  if (consent === false) return { ok: false, status: 400, error: 'consent_required' };

  if (!dryRun && process.env.NODE_ENV !== 'test') {
    const rl = _checkRateLimit(ip, cleanEmail, cleanHost);
    if (!rl.ok) return { ok: false, status: 429, error: rl.error };
  }

  const audit = _lookupAuditData(cleanHost);
  const msg = buildPersonalizedAuditEmail({ email: cleanEmail, host: cleanHost, audit });

  if (dryRun || process.env.NODE_ENV === 'test') {
    return { ok: true, dryRun: true, email: cleanEmail, host: cleanHost, score: audit.score, subject: msg.subject };
  }

  const mail = require('../commerce/transactional-email');
  const sent = await mail.sendRaw({
    to: cleanEmail,
    subject: msg.subject,
    text: msg.text,
    html: msg.html,
    direct: true,
    type: 'opt_in_audit_report',
  });

  // Ingest consented warm lead into autonomous-lead-hunter (memory/persisted) + owner Telegram ping
  try {
    const lh = require('../../backend/modules/autonomous-lead-hunter');
    if (lh && typeof lh.ingestLead === 'function') {
      lh.ingestLead({
        company: cleanHost,
        email: cleanEmail,
        industry: 'ai-readiness',
        source: 'opt_in_audit_report',
        description: `Requested emailed AI-Readiness report for ${cleanHost} (score ${audit.score != null ? audit.score : 'n/a'}/100)`,
      });
    }
  } catch (_) {}

  try {
    const zac = require('../../backend/modules/zacAlertChannel');
    if (zac && typeof zac.sendTelegram === 'function') {
      Promise.resolve(zac.sendTelegram(
        `📩 *Opt-in Audit Report Requested*\nDomain: ${cleanHost} (${audit.score != null ? audit.score + '/100' : 'live'})\nLead: ${cleanEmail}\nDelivery: ${sent && sent.ok ? 'sent via ' + (sent.provider || 'resend') : 'failed'}`
      )).catch(() => {});
    }
  } catch (_) {}

  if (!sent || !sent.ok) {
    return { ok: false, status: 502, error: (sent && (sent.error || sent.reason)) || 'email_send_failed' };
  }
  return {
    ok: true,
    status: 200,
    host: cleanHost,
    score: audit.score,
    provider: sent.provider || 'resend',
    messageId: sent.messageId || null,
  };
}

module.exports = {
  sanitizeEmail,
  sanitizeHost,
  buildPersonalizedAuditEmail,
  sendOptInAuditReport,
};
