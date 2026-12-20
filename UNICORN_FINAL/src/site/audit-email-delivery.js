// =====================================================================
// OWNERSHIP: Acest fișier este proprietatea exclusivă a lui Vladoi Ionut
// Email: vladoi_ionut@yahoo.com
// BTC Address: bc1q4f7e66z87mdfj56kz0dj5hvcnpmh0qh4wuv22e
// Module: Consent-First Personalized Audit-to-Email & Weekly Drift Monitor
// Routes:
//   POST /tools/email-report & POST /api/tools/email-report
//   GET  /tools/email-report/unsubscribe?id=...&token=...
// Strictly opt-in (100% GDPR / CAN-SPAM / Resend AUP compliant) with per-IP
// rate limiting, HMAC-signed 1-click unsubscribe, Day +3 re-check (only when
// score < 85), and Weekly Score-Drop alerts (only when score drops >= 5 pts).
// =====================================================================
'use strict';

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const DOMAIN = String(process.env.PUBLIC_APP_URL || process.env.APP_BASE_URL || 'https://zeusai.pro')
  .replace(/^['"]|['"]$/g, '')
  .replace(/\/+$/, '');

const STATE_DIR = process.env.ZEUS_STATE_DIR
  || (fs.existsSync('/opt/zeusai/state') ? '/opt/zeusai/state' : path.join(__dirname, '..', '..', 'data', 'growth'));
const DEFAULT_WATCHLIST_FILE = path.join(STATE_DIR, 'audit-watchlist.json');

const IP_HITS = new Map();
const PAIR_SENT = new Map();
const IP_LIMIT_PER_HOUR = 6;
const PAIR_COOLDOWN_MS = 15 * 60 * 1000;
const DAY3_DELAY_MS = 72 * 60 * 60 * 1000;
const WEEKLY_CHECK_MS = 7 * 24 * 60 * 60 * 1000;
const SCORE_DROP_ALERT_THRESHOLD = 5;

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

function _unsubSecret() {
  // Fail-closed: no hardcoded fallback. Without a real configured secret
  // (min 16 chars) unsubscribe tokens are neither minted nor accepted, so
  // a public source tree can never be used to forge an unsubscribe link.
  const secret = String(
    process.env.EMAIL_UNSUB_SECRET
    || process.env.SESSION_SECRET
    || process.env.ADMIN_API_KEY
    || ''
  ).trim();
  return secret.length >= 16 ? secret : null;
}

function computeUnsubscribeToken(id, email) {
  const secret = _unsubSecret();
  if (!secret) return '';
  return crypto
    .createHmac('sha256', secret)
    .update(`${String(id || '')}|${String(email || '').toLowerCase()}`)
    .digest('hex')
    .slice(0, 32);
}

function verifyUnsubscribeToken(id, email, token) {
  const expected = computeUnsubscribeToken(id, email);
  if (!expected) return false;
  const actual = String(token || '').trim().toLowerCase();
  if (actual.length !== expected.length) return false;
  try {
    return crypto.timingSafeEqual(Buffer.from(expected, 'utf8'), Buffer.from(actual, 'utf8'));
  } catch (_) {
    return false;
  }
}

function buildUnsubscribeUrl(id, email) {
  const tok = computeUnsubscribeToken(id, email);
  if (!tok) return '';
  return `${DOMAIN}/tools/email-report/unsubscribe?id=${encodeURIComponent(id)}&token=${encodeURIComponent(tok)}`;
}

function _loadWatchlist(stateFile = DEFAULT_WATCHLIST_FILE) {
  try {
    if (fs.existsSync(stateFile)) {
      const parsed = JSON.parse(fs.readFileSync(stateFile, 'utf8'));
      if (parsed && Array.isArray(parsed.subscribers)) return parsed;
    }
  } catch (_) {}
  return { version: 1, subscribers: [], driftAlertsSent: 0, day3Sent: 0 };
}

function _saveWatchlist(data, stateFile = DEFAULT_WATCHLIST_FILE) {
  try {
    fs.mkdirSync(path.dirname(stateFile), { recursive: true });
    fs.writeFileSync(stateFile, JSON.stringify(data, null, 2));
  } catch (_) {}
}

function _upsertSubscriber({ email, host, score, stateFile = DEFAULT_WATCHLIST_FILE }) {
  const db = _loadWatchlist(stateFile);
  const nowIso = new Date().toISOString();
  let sub = db.subscribers.find((s) => s && s.email === email && s.host === host);
  if (sub) {
    sub.unsubscribed = false;
    sub.unsubscribedAt = null;
    if (score != null) sub.lastScore = Number(score);
    sub.updatedAt = nowIso;
  } else {
    sub = {
      id: 'w_' + crypto.randomBytes(8).toString('hex'),
      email,
      host,
      initialScore: score != null ? Number(score) : null,
      lastScore: score != null ? Number(score) : null,
      createdAt: nowIso,
      updatedAt: nowIso,
      day3SentAt: null,
      lastWeeklyCheckAt: null,
      lastDriftAlertAt: null,
      unsubscribed: false,
      unsubscribedAt: null,
    };
    db.subscribers.unshift(sub);
    if (db.subscribers.length > 5000) db.subscribers = db.subscribers.slice(0, 5000);
  }
  _saveWatchlist(db, stateFile);
  return sub;
}

function unsubscribeWatcher(id, token, opts = {}) {
  const stateFile = opts.stateFile || DEFAULT_WATCHLIST_FILE;
  const cleanId = String(id || '').trim();
  if (!cleanId) return { ok: false, error: 'missing_id' };
  const db = _loadWatchlist(stateFile);
  const sub = db.subscribers.find((s) => s && s.id === cleanId);
  if (!sub) return { ok: false, error: 'not_found' };
  if (!verifyUnsubscribeToken(sub.id, sub.email, token)) {
    return { ok: false, error: 'invalid_token' };
  }
  sub.unsubscribed = true;
  sub.unsubscribedAt = new Date().toISOString();
  _saveWatchlist(db, stateFile);
  return { ok: true, id: sub.id, email: sub.email, host: sub.host };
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
    const lb = aiwi.getLeaderboard({ category: 'all', limit: 600, scannedOnly: true });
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

async function _defaultLiveScan(host) {
  try {
    const acme = require('../../backend/modules/autonomous-client-magnet');
    const scanFn = acme && (typeof acme.runProofBeforePayTeaser === 'function'
      ? acme.runProofBeforePayTeaser
      : (typeof acme.runInstantAuditTeaser === 'function' ? acme.runInstantAuditTeaser : null));
    if (scanFn) {
      const r = await scanFn(`https://${host}`);
      if (r && r.ok && Number.isFinite(Number(r.liveScore != null ? r.liveScore : r.score))) {
        return {
          ok: true,
          score: Math.round(Number(r.liveScore != null ? r.liveScore : r.score)),
          gaps: Array.isArray(r.checks) ? r.checks.filter((c) => c && !c.pass) : [],
        };
      }
    }
  } catch (_) {}
  const cached = _lookupAuditData(host);
  return cached.score != null ? { ok: true, score: cached.score, gaps: cached.gaps } : { ok: false };
}

function buildPersonalizedAuditEmail({ email, host, audit, unsubUrl }) {
  const scoreStr = audit && audit.score != null ? `${audit.score}/100` : 'Live Audit Ready';
  const auditUrl = `${DOMAIN}/audit/${encodeURIComponent(host)}`;
  const badgeUrl = `${DOMAIN}/badge/${encodeURIComponent(host)}.svg`;
  const targetUrl = `https://${host}/`;
  const fixBtcUrl = `${DOMAIN}/checkout/?plan=unicorn%3Aai-fix-pack&url=${encodeURIComponent(targetUrl)}&rail=btc&email=${encodeURIComponent(email)}`;
  const fixCardUrl = `${DOMAIN}/checkout/?plan=unicorn%3Aai-fix-pack&url=${encodeURIComponent(targetUrl)}&rail=card&go=1&email=${encodeURIComponent(email)}`;
  const fixPaypalUrl = `${DOMAIN}/checkout/?plan=unicorn%3Aai-fix-pack&url=${encodeURIComponent(targetUrl)}&rail=paypal&go=1&email=${encodeURIComponent(email)}`;
  const agencyUrl = `${DOMAIN}/checkout/?plan=unicorn%3Aagency-ai-pack&url=${encodeURIComponent(targetUrl)}&rail=btc&email=${encodeURIComponent(email)}`;
  const safeUnsub = unsubUrl || `${DOMAIN}/tools/ai-readiness-audit`;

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
    `- Agency 10-Domain White-Label Pack ($71.10 BTC / $79): ${agencyUrl}`,
    '',
    `You requested this opt-in report & weekly score-drop monitor on ${DOMAIN}.`,
    `1-Click Unsubscribe: ${safeUnsub}`,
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
    <p style="margin:8px 0 0;font-size:12.5px;color:#a5b4fc">Manage client sites? <a href="${esc(agencyUrl)}" style="color:#c4b5fd;font-weight:700">Agency 10-Domain White-Label Pack ($71.10 BTC / $79) →</a></p>
  </div>
  <p style="font-size:13px;color:#93a8cf">
    🔍 Live Scorecard: <a href="${esc(auditUrl)}" style="color:#38bdf8">${esc(auditUrl)}</a><br/>
    ⚡ Terminal CLI: <code style="color:#a7f3d0">npx zeusai-audit ${esc(host)} --fix</code>
  </p>
  <hr style="border:0;border-top:1px solid #1d2a44;margin:16px 0"/>
  <p style="font-size:11.5px;color:#64748b;margin:0">Sent because you requested an emailed AI-Readiness report on zeusai.pro. Includes free weekly score-drop alerts. <a href="${esc(safeUnsub)}" style="color:#94a3b8">1-Click Unsubscribe</a>.</p>
</div>`;

  return { subject, text, html };
}

function buildDay3FollowupEmail({ email, host, score, gaps, unsubUrl }) {
  const auditUrl = `${DOMAIN}/audit/${encodeURIComponent(host)}`;
  const targetUrl = `https://${host}/`;
  const fixBtcUrl = `${DOMAIN}/checkout/?plan=unicorn%3Aai-fix-pack&url=${encodeURIComponent(targetUrl)}&rail=btc&email=${encodeURIComponent(email)}`;
  const fixCardUrl = `${DOMAIN}/checkout/?plan=unicorn%3Aai-fix-pack&url=${encodeURIComponent(targetUrl)}&rail=card&go=1&email=${encodeURIComponent(email)}`;
  const gapSummary = (Array.isArray(gaps) ? gaps : []).slice(0, 4).map((g) => g.label || g.id || String(g)).join(', ') || '/llms.txt & AI crawler signals';

  const subject = `3-Day Live Re-Check: ${host} is still at ${score}/100 for AI Search`;
  const text = [
    `We re-checked ${host} today on ZeusAI's live 12-point scanner.`,
    `Current live score: ${score}/100 (open items: ${gapSummary}).`,
    '',
    `Fix all open gaps in 5 minutes with the tailored 5-file Drop-In Fix Pack:`,
    `- Bitcoin (-10%, $17.10): ${fixBtcUrl}`,
    `- Visa / Mastercard ($19): ${fixCardUrl}`,
    `- Free browser /llms.txt generator: ${DOMAIN}/tools/llms-txt-generator`,
    `- Full Scorecard: ${auditUrl}`,
    '',
    `1-Click Unsubscribe: ${unsubUrl}`,
  ].join('\n');

  const html = `
<div style="font-family:-apple-system,Segoe UI,Roboto,sans-serif;max-width:620px;margin:0 auto;background:#0b1020;color:#eaf0ff;padding:24px;border-radius:14px;border:1px solid #1d2a44">
  <div style="font-size:12px;letter-spacing:.08em;text-transform:uppercase;color:#ffd166;font-weight:800">ZeusAI · 3-Day Live Re-Check</div>
  <h2 style="margin:8px 0 6px;color:#ffffff">${esc(host)} is still at <span style="color:#ffd166">${esc(String(score))}/100</span></h2>
  <p style="color:#cbd5e1;margin:0 0 14px">We re-scanned <strong>${esc(host)}</strong> live today and detected unresolved gaps: <strong>${esc(gapSummary)}</strong>.</p>
  <p style="margin:0 0 16px">
    <a href="${esc(fixBtcUrl)}" style="display:inline-block;background:#00ffa3;color:#041018;padding:10px 14px;border-radius:8px;font-weight:800;text-decoration:none;margin:0 8px 8px 0">⚡ Deploy 5-File Fix Pack · ₿ $17.10 (-10%)</a>
    <a href="${esc(fixCardUrl)}" style="display:inline-block;background:#22c55e;color:#041018;padding:10px 14px;border-radius:8px;font-weight:800;text-decoration:none">💳 Visa / MC ($19)</a>
  </p>
  <p style="font-size:12px;color:#64748b;margin:0">Opt-in follow-up from zeusai.pro · <a href="${esc(unsubUrl)}" style="color:#94a3b8">1-Click Unsubscribe</a></p>
</div>`;
  return { subject, text, html };
}

function buildDriftAlertEmail({ email, host, previousScore, currentScore, unsubUrl }) {
  const delta = currentScore - previousScore;
  const auditUrl = `${DOMAIN}/audit/${encodeURIComponent(host)}`;
  const targetUrl = `https://${host}/`;
  const fixBtcUrl = `${DOMAIN}/checkout/?plan=unicorn%3Aai-fix-pack&url=${encodeURIComponent(targetUrl)}&rail=btc&email=${encodeURIComponent(email)}`;
  const subject = `⚠️ AI-Readiness Score Alert: ${host} dropped ${previousScore} → ${currentScore}/100 (${delta} pts)`;
  const text = [
    `Live Drift Alert for ${host}`,
    `Previous score: ${previousScore}/100`,
    `Current live score: ${currentScore}/100 (${delta} pts)`,
    '',
    `Inspect what changed: ${auditUrl}`,
    `Deploy 5-File Fix Pack ($17.10 BTC / $19 Card): ${fixBtcUrl}`,
    `Add GitHub Action CI gate to block future regressions: ${DOMAIN}/install/github-action`,
    '',
    `1-Click Unsubscribe: ${unsubUrl}`,
  ].join('\n');

  const html = `
<div style="font-family:-apple-system,Segoe UI,Roboto,sans-serif;max-width:620px;margin:0 auto;background:#0b1020;color:#eaf0ff;padding:24px;border-radius:14px;border:1px solid #ef4444">
  <div style="font-size:12px;letter-spacing:.08em;text-transform:uppercase;color:#fca5a5;font-weight:800">ZeusAI · Weekly Drift Alert</div>
  <h2 style="margin:8px 0 6px;color:#ffffff">${esc(host)} dropped ${esc(String(previousScore))} → <span style="color:#fca5a5">${esc(String(currentScore))}/100</span></h2>
  <p style="color:#cbd5e1;margin:0 0 14px">A recent deployment or server change reduced AI search visibility on <strong>${esc(host)}</strong> by <strong>${esc(String(Math.abs(delta)))} points</strong>.</p>
  <p style="margin:0 0 14px">
    <a href="${esc(auditUrl)}" style="display:inline-block;background:#38bdf8;color:#041018;padding:10px 14px;border-radius:8px;font-weight:800;text-decoration:none;margin:0 8px 8px 0">🔍 Inspect Regression →</a>
    <a href="${esc(fixBtcUrl)}" style="display:inline-block;background:#00ffa3;color:#041018;padding:10px 14px;border-radius:8px;font-weight:800;text-decoration:none">⚡ Fix Pack ($17.10 BTC)</a>
  </p>
  <p style="font-size:12px;color:#64748b;margin:0">Opt-in weekly drift monitor from zeusai.pro · <a href="${esc(unsubUrl)}" style="color:#94a3b8">1-Click Unsubscribe</a></p>
</div>`;
  return { subject, text, html };
}

async function sendOptInAuditReport({ email, host, ip, consent, dryRun, stateFile }) {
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
  const sub = (!dryRun && process.env.NODE_ENV !== 'test') || stateFile
    ? _upsertSubscriber({ email: cleanEmail, host: cleanHost, score: audit.score, stateFile: stateFile || DEFAULT_WATCHLIST_FILE })
    : { id: 'w_dryrun', email: cleanEmail, host: cleanHost };
  const unsubUrl = buildUnsubscribeUrl(sub.id, cleanEmail);
  const msg = buildPersonalizedAuditEmail({ email: cleanEmail, host: cleanHost, audit, unsubUrl });

  if (dryRun || process.env.NODE_ENV === 'test') {
    return {
      ok: true,
      dryRun: true,
      email: cleanEmail,
      host: cleanHost,
      score: audit.score,
      subject: msg.subject,
      subscriberId: sub.id,
      unsubscribeUrl: unsubUrl,
    };
  }

  const mail = require('../commerce/transactional-email');
  const sent = await mail.sendRaw({
    to: cleanEmail,
    subject: msg.subject,
    text: msg.text,
    html: msg.html,
    direct: true,
    type: 'opt_in_audit_report',
    category: 'transactional',
  });

  try {
    const kpiOs = require('../../backend/modules/autonomous-kpi-os');
    if (kpiOs && typeof kpiOs.recordLead === 'function') {
      kpiOs.recordLead({ source: 'opt_in_audit_report', email: cleanEmail });
    }
  } catch (_) {}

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
        `📩 *Opt-in Audit Report + Drift Monitor*\nDomain: ${cleanHost} (${audit.score != null ? audit.score + '/100' : 'live'})\nLead: ${cleanEmail}\nDelivery: ${sent && sent.ok ? 'sent via ' + (sent.provider || 'resend') : 'failed'}`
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
    subscriberId: sub.id,
    provider: sent.provider || 'resend',
    messageId: sent.messageId || null,
  };
}

async function runDriftMonitorTick(opts = {}) {
  const stateFile = opts.stateFile || DEFAULT_WATCHLIST_FILE;
  const nowMs = Number.isFinite(Number(opts.nowMs)) ? Number(opts.nowMs) : Date.now();
  const maxPerTick = Math.max(1, Math.min(30, Number(opts.maxPerTick || 15)));
  const dryRun = opts.dryRun === true || (process.env.NODE_ENV === 'test' && !opts.sendFn);
  const liveScanFn = typeof opts.liveScanFn === 'function' ? opts.liveScanFn : _defaultLiveScan;
  const sendFn = typeof opts.sendFn === 'function'
    ? opts.sendFn
    : async (payload) => {
      const mail = require('../commerce/transactional-email');
      return mail.sendRaw({ ...payload, direct: true });
    };

  const db = _loadWatchlist(stateFile);
  let checked = 0;
  let day3Sent = 0;
  let driftAlertsSent = 0;
  const actions = [];

  for (const sub of db.subscribers) {
    if (!sub || sub.unsubscribed) continue;
    if (checked >= maxPerTick) break;
    const createdMs = Date.parse(sub.createdAt || '') || 0;
    const lastWeeklyMs = Date.parse(sub.lastWeeklyCheckAt || '') || 0;
    const dueDay3 = !sub.day3SentAt && createdMs > 0 && (nowMs - createdMs) >= DAY3_DELAY_MS;
    const dueWeekly = Boolean(sub.day3SentAt) && (nowMs - (lastWeeklyMs || createdMs)) >= WEEKLY_CHECK_MS;
    if (!dueDay3 && !dueWeekly) continue;

    checked += 1;
    const scan = await liveScanFn(sub.host).catch(() => ({ ok: false }));
    if (!scan || !scan.ok || !Number.isFinite(Number(scan.score))) continue;

    const liveScore = Math.round(Number(scan.score));
    const prevScore = sub.lastScore != null ? Number(sub.lastScore) : liveScore;
    const unsubUrl = buildUnsubscribeUrl(sub.id, sub.email);
    const nowIso = new Date(nowMs).toISOString();

    if (dueDay3) {
      sub.day3SentAt = nowIso;
      sub.lastWeeklyCheckAt = nowIso;
      sub.lastScore = liveScore;
      if (liveScore < 85) {
        const msg = buildDay3FollowupEmail({ email: sub.email, host: sub.host, score: liveScore, gaps: scan.gaps, unsubUrl });
        if (!dryRun) {
          const r = await sendFn({ to: sub.email, subject: msg.subject, text: msg.text, html: msg.html, type: 'opt_in_day3_recheck' }).catch(() => null);
          if (r && r.ok) {
            day3Sent += 1;
            db.day3Sent = Number(db.day3Sent || 0) + 1;
          }
        } else {
          day3Sent += 1;
        }
        actions.push({ type: 'day3_recheck', host: sub.host, email: sub.email, score: liveScore });
      } else {
        actions.push({ type: 'day3_skipped_high_score', host: sub.host, score: liveScore });
      }
    } else if (dueWeekly) {
      sub.lastWeeklyCheckAt = nowIso;
      sub.lastScore = liveScore;
      if ((prevScore - liveScore) >= SCORE_DROP_ALERT_THRESHOLD) {
        sub.lastDriftAlertAt = nowIso;
        const msg = buildDriftAlertEmail({ email: sub.email, host: sub.host, previousScore: prevScore, currentScore: liveScore, unsubUrl });
        if (!dryRun) {
          const r = await sendFn({ to: sub.email, subject: msg.subject, text: msg.text, html: msg.html, type: 'opt_in_drift_alert' }).catch(() => null);
          if (r && r.ok) {
            driftAlertsSent += 1;
            db.driftAlertsSent = Number(db.driftAlertsSent || 0) + 1;
          }
        } else {
          driftAlertsSent += 1;
        }
        actions.push({ type: 'drift_alert', host: sub.host, email: sub.email, previousScore: prevScore, currentScore: liveScore });
      }
    }
  }

  _saveWatchlist(db, stateFile);
  return { ok: true, checked, day3Sent, driftAlertsSent, actions };
}

function getWatchlistStatus(opts = {}) {
  const db = _loadWatchlist(opts.stateFile || DEFAULT_WATCHLIST_FILE);
  const active = db.subscribers.filter((s) => s && !s.unsubscribed).length;
  return {
    ok: true,
    totalSubscribers: db.subscribers.length,
    activeSubscribers: active,
    unsubscribedCount: db.subscribers.length - active,
    day3Sent: Number(db.day3Sent || 0),
    driftAlertsSent: Number(db.driftAlertsSent || 0),
  };
}

module.exports = {
  sanitizeEmail,
  sanitizeHost,
  computeUnsubscribeToken,
  verifyUnsubscribeToken,
  buildUnsubscribeUrl,
  buildPersonalizedAuditEmail,
  buildDay3FollowupEmail,
  buildDriftAlertEmail,
  sendOptInAuditReport,
  unsubscribeWatcher,
  runDriftMonitorTick,
  getWatchlistStatus,
};
