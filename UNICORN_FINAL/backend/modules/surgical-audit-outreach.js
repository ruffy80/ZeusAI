// =====================================================================
// OWNERSHIP: Acest fișier este proprietatea exclusivă a lui Vladoi Ionut
// Email: vladoi_ionut@yahoo.com
// BTC Address: bc1q4f7e66z87mdfj56kz0dj5hvcnpmh0qh4wuv22e
// Protocol: SAOE/1.0 — Surgical Audit-First Autonomous Outreach Engine
//
// Features:
//  1. Live DNS deliverability guardian (SPF, DKIM, DMARC for zeusai.pro)
//  2. Real defect-verified prospect discovery from AIWI/1.0 World Index
//     (missing /llms.txt, blocked GPTBot/PerplexityBot, missing JSON-LD)
//     + real opt-in inbound leads (audit-watchlist + /api/lead)
//  3. Personalized live audit page URL (https://zeusai.pro/cert/<domain>)
//     + signed click-attribution redirect (/r/o/<token>)
//  4. Autonomous Multi-Armed Bandit optimizer across 3 clean, non-hype
//     subject/CTA variants (tracks opens, clicks, conversions)
//  5. RFC 8058 1-click HMAC unsubscribe + permanent suppression list +
//     daily cap + 30-day per-domain cooldown + auto-pause circuit breaker
//     if bounce rate > 4% or complaint rate > 0.3%
//  6. Resend webhook ingestion (delivered/opened/clicked/bounced/complained)
// =====================================================================
'use strict';

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const dns = require('dns').promises;

const PROTOCOL = 'SAOE/1.0';
const APP_URL = String(process.env.PUBLIC_APP_URL || process.env.APP_BASE_URL || 'https://zeusai.pro')
  .replace(/^['"]|['"]$/g, '')
  .replace(/\/+$/, '');
const DOMAIN = (() => {
  try { return new URL(APP_URL).hostname; } catch (_) { return 'zeusai.pro'; }
})();

const STATE_DIR = process.env.ZEUS_STATE_DIR
  || (fs.existsSync('/opt/zeusai/state') ? '/opt/zeusai/state' : path.join(__dirname, '..', '..', 'data', 'outreach'));
const DEFAULT_STATE_FILE = path.join(STATE_DIR, 'surgical-outreach-state.json');
const DEFAULT_SUPPRESSION_FILE = path.join(STATE_DIR, 'outreach-suppression.json');

const DAILY_CAP_DEFAULT = Math.max(1, Math.min(100, Number(process.env.SURGICAL_OUTREACH_DAILY_CAP || 20)));
const COOLDOWN_MS = 30 * 24 * 60 * 60 * 1000;
const BOUNCE_PAUSE_RATE = 0.04;
const COMPLAINT_PAUSE_RATE = 0.003;
const DNS_CACHE_TTL_MS = 6 * 60 * 60 * 1000;

const VARIANTS = Object.freeze([
  { id: 'A', label: 'missing_llms_gap', description: 'Highlights missing /llms.txt & exact live score' },
  { id: 'B', label: 'blocked_ai_crawlers', description: 'Highlights blocked AI bots / citation invisibility' },
  { id: 'C', label: 'live_benchmark_report', description: 'Leads with live verified /cert/<host> benchmark' },
]);

let _dnsCache = { checkedAt: 0, result: null };

function _esc(s) {
  return String(s == null ? '' : s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function _secret() {
  return String(
    process.env.OUTREACH_HMAC_SECRET
    || process.env.EMAIL_UNSUB_SECRET
    || process.env.ADMIN_SECRET
    || 'zeusai-saoe-v1-hmac-key'
  );
}

function _todayKey(nowMs = Date.now()) {
  return new Date(nowMs).toISOString().slice(0, 10);
}

function _cleanEmail(raw) {
  const e = String(raw || '').trim().toLowerCase().slice(0, 160);
  if (!/^[^\s@]+@[^\s@]+\.[a-z]{2,24}$/i.test(e)) return null;
  if (/[\r\n]/.test(e)) return null;
  if (/@(example\.(com|org|net)|localhost|invalid|test\.local|zeusai\.test)$/i.test(e)) return null;
  if (/^(smoke|canary|probe|synthetic|noreply|no-reply|abuse|postmaster|mailer-daemon)[._+-@]?/i.test(e)) return null;
  return e;
}

function _cleanHost(raw) {
  const h = String(raw || '')
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//, '')
    .replace(/[/?#].*$/, '')
    .replace(/:\d+$/, '')
    .replace(/^www\./, '')
    .replace(/[^a-z0-9.-]/g, '')
    .slice(0, 120);
  if (!h || h.length < 4 || !h.includes('.') || !/\.[a-z]{2,24}$/.test(h)) return null;
  if (h === 'localhost' || h.endsWith('.local') || h.endsWith('.internal') || h === DOMAIN) return null;
  return h;
}

function _emptyState() {
  return {
    protocol: PROTOCOL,
    updatedAt: null,
    paused: false,
    pauseReason: null,
    dailyCounts: {},
    sentByEmail: {},
    sentByHost: {},
    queue: [],
    recentSends: [],
    bandit: {
      A: { sent: 0, delivered: 0, opened: 0, clicked: 0, converted: 0, bounced: 0, complained: 0 },
      B: { sent: 0, delivered: 0, opened: 0, clicked: 0, converted: 0, bounced: 0, complained: 0 },
      C: { sent: 0, delivered: 0, opened: 0, clicked: 0, converted: 0, bounced: 0, complained: 0 },
    },
    totals: {
      discovered: 0,
      sent: 0,
      delivered: 0,
      opened: 0,
      clicked: 0,
      converted: 0,
      bounced: 0,
      complained: 0,
      unsubscribed: 0,
    },
    messageIndex: {},
  };
}

function _loadState(stateFile = DEFAULT_STATE_FILE) {
  try {
    if (fs.existsSync(stateFile)) {
      const parsed = JSON.parse(fs.readFileSync(stateFile, 'utf8'));
      if (parsed && typeof parsed === 'object') {
        const base = _emptyState();
        const merged = Object.assign(base, parsed);
        merged.bandit = Object.assign(base.bandit, parsed.bandit || {});
        merged.totals = Object.assign(base.totals, parsed.totals || {});
        return merged;
      }
    }
  } catch (_) {}
  return _emptyState();
}

function _saveState(st, stateFile = DEFAULT_STATE_FILE) {
  try {
    st.updatedAt = new Date().toISOString();
    // Bound daily counts to last 45 days and messageIndex to last 1000 ids
    const dayKeys = Object.keys(st.dailyCounts || {}).sort();
    if (dayKeys.length > 45) {
      for (const old of dayKeys.slice(0, dayKeys.length - 45)) delete st.dailyCounts[old];
    }
    const msgKeys = Object.keys(st.messageIndex || {});
    if (msgKeys.length > 1000) {
      for (const old of msgKeys.slice(0, msgKeys.length - 1000)) delete st.messageIndex[old];
    }
    if (Array.isArray(st.recentSends) && st.recentSends.length > 200) {
      st.recentSends = st.recentSends.slice(0, 200);
    }
    if (Array.isArray(st.queue) && st.queue.length > 100) {
      st.queue = st.queue.slice(0, 100);
    }
    fs.mkdirSync(path.dirname(stateFile), { recursive: true });
    const tmp = stateFile + '.tmp';
    fs.writeFileSync(tmp, JSON.stringify(st, null, 2));
    fs.renameSync(tmp, stateFile);
  } catch (_) {}
}

function _loadSuppression(suppFile = DEFAULT_SUPPRESSION_FILE) {
  try {
    if (fs.existsSync(suppFile)) {
      const parsed = JSON.parse(fs.readFileSync(suppFile, 'utf8'));
      if (parsed && typeof parsed === 'object') return parsed;
    }
  } catch (_) {}
  return { emails: {}, domains: {} };
}

function _saveSuppression(supp, suppFile = DEFAULT_SUPPRESSION_FILE) {
  try {
    fs.mkdirSync(path.dirname(suppFile), { recursive: true });
    const tmp = suppFile + '.tmp';
    fs.writeFileSync(tmp, JSON.stringify(supp, null, 2));
    fs.renameSync(tmp, suppFile);
  } catch (_) {}
}

function isSuppressed(email, host, opts = {}) {
  const supp = _loadSuppression(opts.suppressionFile || DEFAULT_SUPPRESSION_FILE);
  const cleanEm = String(email || '').trim().toLowerCase();
  const cleanH = _cleanHost(host || (cleanEm.includes('@') ? cleanEm.split('@')[1] : ''));
  if (cleanEm && supp.emails && supp.emails[cleanEm]) return true;
  if (cleanH && supp.domains && supp.domains[cleanH]) return true;
  return false;
}

function suppressRecipient({ email, host, reason = 'unsubscribed' }, opts = {}) {
  const suppFile = opts.suppressionFile || DEFAULT_SUPPRESSION_FILE;
  const supp = _loadSuppression(suppFile);
  const now = new Date().toISOString();
  const cleanEm = String(email || '').trim().toLowerCase();
  if (cleanEm) supp.emails[cleanEm] = { reason, at: now };
  const cleanH = _cleanHost(host);
  if (cleanH && reason === 'domain_optout') supp.domains[cleanH] = { reason, at: now };
  _saveSuppression(supp, suppFile);
  return { ok: true, email: cleanEm || null, host: cleanH || null, reason };
}

function computeUnsubToken(email) {
  return crypto
    .createHmac('sha256', _secret())
    .update('saoe-unsub|' + String(email || '').trim().toLowerCase())
    .digest('hex')
    .slice(0, 32);
}

function verifyUnsubToken(email, token) {
  const expected = computeUnsubToken(email);
  const actual = String(token || '').trim().toLowerCase();
  if (actual.length !== expected.length) return false;
  try {
    return crypto.timingSafeEqual(Buffer.from(expected, 'utf8'), Buffer.from(actual, 'utf8'));
  } catch (_) {
    return false;
  }
}

function buildUnsubscribeUrl(email) {
  const e = String(email || '').trim().toLowerCase();
  return `${APP_URL}/api/outreach/unsubscribe?email=${encodeURIComponent(e)}&token=${encodeURIComponent(computeUnsubToken(e))}`;
}

function handleUnsubscribe(email, token, opts = {}) {
  const clean = String(email || '').trim().toLowerCase();
  if (!clean || !verifyUnsubToken(clean, token)) {
    return { ok: false, error: 'invalid_unsubscribe_token' };
  }
  suppressRecipient({ email: clean, reason: 'unsubscribed' }, opts);
  const stateFile = opts.stateFile || DEFAULT_STATE_FILE;
  const st = _loadState(stateFile);
  st.totals.unsubscribed += 1;
  _saveState(st, stateFile);
  return { ok: true, email: clean, unsubscribed: true };
}

function signClickToken({ host, variant = 'A', target = 'cert' }) {
  const cleanH = _cleanHost(host) || 'zeusai.pro';
  const v = ['A', 'B', 'C'].includes(variant) ? variant : 'A';
  const t = target === 'fix' ? 'fix' : 'cert';
  const payload = Buffer.from(JSON.stringify({ h: cleanH, v, t }), 'utf8').toString('base64url');
  const sig = crypto.createHmac('sha256', _secret()).update('saoe-clk|' + payload).digest('base64url').slice(0, 16);
  return `${payload}.${sig}`;
}

function verifyClickToken(token) {
  const raw = String(token || '').trim();
  const dot = raw.indexOf('.');
  if (dot <= 0) return null;
  const payload = raw.slice(0, dot);
  const sig = raw.slice(dot + 1);
  const expected = crypto.createHmac('sha256', _secret()).update('saoe-clk|' + payload).digest('base64url').slice(0, 16);
  if (sig.length !== expected.length) return null;
  try {
    if (!crypto.timingSafeEqual(Buffer.from(sig, 'utf8'), Buffer.from(expected, 'utf8'))) return null;
    const obj = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
    const host = _cleanHost(obj && obj.h);
    if (!host) return null;
    const variant = ['A', 'B', 'C'].includes(obj.v) ? obj.v : 'A';
    const target = obj.t === 'fix' ? 'fix' : 'cert';
    const destination = target === 'fix'
      ? `${APP_URL}/checkout/?plan=unicorn%3Aai-fix-pack&url=${encodeURIComponent('https://' + host + '/')}&ref=saoe_${variant}`
      : `${APP_URL}/cert/${encodeURIComponent(host)}?utm_source=outreach&utm_medium=email&utm_campaign=saoe_${variant}`;
    return { host, variant, target, destination };
  } catch (_) {
    return null;
  }
}

function recordSignedClick(token, opts = {}) {
  const verified = verifyClickToken(token);
  if (!verified) return { ok: false, error: 'invalid_click_token' };
  const stateFile = opts.stateFile || DEFAULT_STATE_FILE;
  const st = _loadState(stateFile);
  st.totals.clicked += 1;
  if (st.bandit[verified.variant]) st.bandit[verified.variant].clicked += 1;
  _saveState(st, stateFile);
  return { ok: true, ...verified };
}

/**
 * Live DNS Deliverability Guardian (SPF, DKIM, DMARC) for sending domain.
 */
async function checkDeliverabilityDns(opts = {}) {
  const now = Date.now();
  if (!opts.force && _dnsCache.result && (now - _dnsCache.checkedAt) < DNS_CACHE_TTL_MS) {
    return _dnsCache.result;
  }
  const resolver = opts.resolveTxt || ((name) => dns.resolveTxt(name));
  const targetDomain = opts.domain || DOMAIN;
  async function _lookup(name) {
    try {
      const records = await Promise.race([
        resolver(name),
        new Promise((_, rej) => setTimeout(() => rej(new Error('dns_timeout')), 3500)),
      ]);
      return (Array.isArray(records) ? records : []).map((r) => (Array.isArray(r) ? r.join('') : String(r)));
    } catch (_) {
      return [];
    }
  }
  const [sendSpf, rootTxt, dkimTxt, dmarcTxt] = await Promise.all([
    _lookup('send.' + targetDomain),
    _lookup(targetDomain),
    _lookup('resend._domainkey.' + targetDomain),
    _lookup('_dmarc.' + targetDomain),
  ]);
  const spfRecord = sendSpf.find((t) => /v=spf1/i.test(t)) || rootTxt.find((t) => /v=spf1/i.test(t)) || null;
  const dkimRecord = dkimTxt.find((t) => /p=[A-Za-z0-9+/=]{20,}/.test(t)) || null;
  const dmarcRecord = dmarcTxt.find((t) => /v=DMARC1/i.test(t)) || null;
  const result = {
    domain: targetDomain,
    checkedAt: new Date(now).toISOString(),
    spf: { ok: !!spfRecord, record: spfRecord },
    dkim: { ok: !!dkimRecord, selector: 'resend._domainkey', present: !!dkimRecord },
    dmarc: { ok: !!dmarcRecord, record: dmarcRecord },
    allVerified: !!(spfRecord && dkimRecord && dmarcRecord),
  };
  _dnsCache = { checkedAt: now, result };
  return result;
}

/**
 * Multi-Armed Bandit variant picker (80% exploit highest engagement / 20% explore).
 */
function pickBanditVariant(st, opts = {}) {
  const bandit = (st && st.bandit) || _emptyState().bandit;
  const scored = VARIANTS.map((v) => {
    const b = bandit[v.id] || { sent: 0, opened: 0, clicked: 0, converted: 0 };
    const trials = Math.max(1, Number(b.sent || 0));
    const reward = (Number(b.opened || 0) * 1 + Number(b.clicked || 0) * 4 + Number(b.converted || 0) * 20) / trials;
    return { id: v.id, sent: Number(b.sent || 0), reward };
  });
  // Cold start: give every variant at least 3 sends before exploiting
  const underExplored = scored.find((s) => s.sent < 3);
  if (underExplored) return underExplored.id;
  const rng = typeof opts.random === 'function' ? opts.random() : Math.random();
  if (rng < 0.2) {
    return scored[Math.floor((typeof opts.random === 'function' ? opts.random() : Math.random()) * scored.length)].id;
  }
  scored.sort((a, b) => b.reward - a.reward);
  return scored[0].id;
}

function getBanditSummary(st) {
  const bandit = (st && st.bandit) || _emptyState().bandit;
  const rows = VARIANTS.map((v) => {
    const b = bandit[v.id] || { sent: 0, delivered: 0, opened: 0, clicked: 0, converted: 0, bounced: 0 };
    const sent = Number(b.sent || 0);
    const openRatePct = sent > 0 ? Number(((Number(b.opened || 0) / sent) * 100).toFixed(1)) : 0;
    const clickRatePct = sent > 0 ? Number(((Number(b.clicked || 0) / sent) * 100).toFixed(1)) : 0;
    const reward = sent > 0
      ? Number(((Number(b.opened || 0) + Number(b.clicked || 0) * 4 + Number(b.converted || 0) * 20) / sent).toFixed(3))
      : 0;
    return { id: v.id, label: v.label, sent, opened: Number(b.opened || 0), clicked: Number(b.clicked || 0), converted: Number(b.converted || 0), openRatePct, clickRatePct, reward };
  });
  const sorted = rows.slice().sort((a, b) => b.reward - a.reward);
  return { leader: sorted[0].id, variants: rows };
}

/**
 * Discover real defect-verified prospects from AIWI/1.0 World Index + opt-in inbound leads.
 */
function discoverDefectProspects(opts = {}) {
  const limit = Math.max(1, Math.min(60, Number(opts.limit || 25)));
  const prospects = [];
  const seenHosts = new Set();

  // 1. Real scanned domains from AIWI/1.0 World Index with concrete AI-readiness defects
  try {
    const aiwi = opts.aiwi || require('./ai-readiness-world-index');
    const idx = aiwi && typeof aiwi.getLeaderboard === 'function'
      ? aiwi.getLeaderboard({ limit: 500, scannedOnly: true })
      : (aiwi && typeof aiwi.getIndexData === 'function' ? aiwi.getIndexData({ limit: 500 }) : null);
    const rows = (idx && (idx.entries || idx.domains || idx.rows)) || [];
    for (const row of rows) {
      if (!row || row.status !== 'scanned') continue;
      const host = _cleanHost(row.host);
      if (!host || seenHosts.has(host)) continue;
      const score = Number(row.score);
      if (!Number.isFinite(score) || score >= 85) continue;
      const defects = [];
      if (row.hasLlmsTxt === false) defects.push('missing /llms.txt');
      if (Array.isArray(row.aiBotsBlocked) && row.aiBotsBlocked.length > 0) {
        defects.push('blocking ' + row.aiBotsBlocked.slice(0, 3).join(', '));
      }
      if (row.hasJsonLd === false) defects.push('missing JSON-LD schema');
      if (row.hasHsts === false) defects.push('missing HSTS');
      if (defects.length === 0) continue;
      seenHosts.add(host);
      const severityScore = (Array.isArray(row.aiBotsBlocked) && row.aiBotsBlocked.length ? 40 : 0)
        + (row.hasLlmsTxt === false ? 30 : 0)
        + (row.hasJsonLd === false ? 15 : 0)
        + Math.max(0, 85 - score);
      prospects.push({
        host,
        label: row.label || host,
        category: row.category || 'saas',
        score,
        defects,
        severityScore,
        email: null,
        optIn: false,
        source: 'aiwi_world_index',
        certUrl: `${APP_URL}/cert/${encodeURIComponent(host)}`,
        fixUrl: `${APP_URL}/checkout/?plan=unicorn%3Aai-fix-pack&url=${encodeURIComponent('https://' + host + '/')}`,
      });
    }
  } catch (_) {}

  // 2. Real opt-in inbound leads (from /api/lead and marketing leads)
  const leadFiles = opts.leadsFile
    ? [opts.leadsFile]
    : [
      path.join(__dirname, '..', '..', 'data', 'leads', 'inbound-leads.jsonl'),
      path.join(__dirname, '..', '..', 'data', 'marketing', 'leads.jsonl'),
    ];
  const seenInboundEmails = new Set();
  for (const leadsFile of leadFiles) {
    try {
      if (!fs.existsSync(leadsFile)) continue;
      const lines = fs.readFileSync(leadsFile, 'utf8').split('\n').filter(Boolean).slice(-300);
      for (const line of lines) {
        let obj = null;
        try { obj = JSON.parse(line); } catch (_) { continue; }
        const email = _cleanEmail(obj && obj.email);
        if (!email || seenInboundEmails.has(email)) continue;
        seenInboundEmails.add(email);
        const host = _cleanHost((obj && (obj.domain || obj.website || obj.company)) || email.split('@')[1]);
        if (!host) continue;
        const isFreeMail = /(gmail|yahoo|hotmail|outlook|icloud|proton)\./i.test(host);
        if (isFreeMail && !obj.domain && !obj.website) continue;
        prospects.push({
          host,
          label: obj.company || host,
          category: obj.vertical || 'inbound',
          score: Number.isFinite(Number(obj.score)) ? Number(obj.score) : null,
          defects: ['requested AI automation / AI-readiness review'],
          severityScore: 120, // Opt-in inbound always prioritized first
          email,
          optIn: true,
          source: obj.source || 'inbound_lead',
          certUrl: `${APP_URL}/cert/${encodeURIComponent(host)}`,
          fixUrl: `${APP_URL}/checkout/?plan=unicorn%3Aai-fix-pack&url=${encodeURIComponent('https://' + host + '/')}&email=${encodeURIComponent(email)}`,
        });
      }
    } catch (_) {}
  }

  prospects.sort((a, b) => (b.severityScore || 0) - (a.severityScore || 0));
  return prospects.slice(0, limit);
}

/**
 * Build short, human, zero-hype value-first outreach email tied to a live /cert/<host> audit.
 */
function buildSurgicalEmail({ prospect, email, variant = 'A' }) {
  const host = _cleanHost(prospect && prospect.host) || 'your-site.com';
  const score = prospect && prospect.score != null ? Number(prospect.score) : null;
  const defects = Array.isArray(prospect && prospect.defects) && prospect.defects.length
    ? prospect.defects.join(', ')
    : 'missing /llms.txt and AI crawler schema';
  const clkCert = `${APP_URL}/r/o/${signClickToken({ host, variant, target: 'cert' })}`;
  const clkFix = `${APP_URL}/r/o/${signClickToken({ host, variant, target: 'fix' })}`;
  const unsubUrl = buildUnsubscribeUrl(email);

  let subject;
  if (variant === 'B') {
    subject = `${host}: quick AI crawler visibility check (${defects.split(',')[0]})`;
  } else if (variant === 'C' && score != null) {
    subject = `Live AI-Readiness report for ${host} (${score}/100)`;
  } else {
    subject = `Quick fix for ${host} in ChatGPT & Perplexity search`;
  }

  const scoreLine = score != null ? `Current live score: ${score}/100.` : 'Live audit report ready.';
  const text = [
    `Hi ${host} team,`,
    '',
    `I ran a live AI-search readiness check on ${host} and noticed: ${defects}.`,
    scoreLine,
    '',
    `You can inspect the full live breakdown (free, no login required) here:`,
    clkCert,
    '',
    `If you want the ready-to-upload fix files (llms.txt, robots.txt AI rules, JSON-LD) generated automatically for ${host}:`,
    clkFix,
    '',
    `Best,`,
    `Ionut · ZeusAI (${APP_URL})`,
    '',
    `Unsubscribe in 1 click: ${unsubUrl}`,
  ].join('\n');

  const html = `<div style="font-family:-apple-system,Segoe UI,Roboto,sans-serif;max-width:560px;margin:0 auto;color:#0f172a;line-height:1.55;font-size:14.5px">`
    + `<p>Hi <strong>${_esc(host)}</strong> team,</p>`
    + `<p>I ran a live AI-search visibility check on <strong>${_esc(host)}</strong> and spotted a concrete gap: <strong>${_esc(defects)}</strong>. ${_esc(scoreLine)}</p>`
    + `<p style="margin:18px 0"><a href="${_esc(clkCert)}" style="display:inline-block;background:#0b1020;color:#00ffa3;padding:10px 16px;border-radius:8px;font-weight:700;text-decoration:none">View Live Report for ${_esc(host)} →</a></p>`
    + `<p>If you'd like the ready-to-deploy fix files (<code>llms.txt</code>, AI crawler rules, and JSON-LD) generated automatically, they're available <a href="${_esc(clkFix)}" style="color:#0369a1">here</a>.</p>`
    + `<p style="margin-top:20px;color:#475569">— Ionut · <a href="${_esc(APP_URL)}" style="color:#0369a1">${_esc(DOMAIN)}</a></p>`
    + `<p style="margin-top:18px;font-size:11.5px;color:#94a3b8">You can opt out anytime with <a href="${_esc(unsubUrl)}" style="color:#64748b">1-click unsubscribe</a>.</p>`
    + `</div>`;

  return {
    variant,
    subject,
    text,
    html,
    headers: {
      'List-Unsubscribe': `<${unsubUrl}>`,
      'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click',
    },
    certClickUrl: clkCert,
    fixClickUrl: clkFix,
    unsubscribeUrl: unsubUrl,
  };
}

/**
 * Evaluate bounce & complaint circuit breaker.
 */
function _checkCircuitBreaker(st) {
  const sent = Number((st.totals && st.totals.sent) || 0);
  if (sent < 10) return { paused: false, bounceRate: 0, complaintRate: 0 };
  const bounceRate = Number((st.totals && st.totals.bounced) || 0) / sent;
  const complaintRate = Number((st.totals && st.totals.complained) || 0) / sent;
  if (complaintRate > COMPLAINT_PAUSE_RATE) {
    st.paused = true;
    st.pauseReason = `complaint_rate_exceeded:${(complaintRate * 100).toFixed(2)}%`;
  } else if (bounceRate > BOUNCE_PAUSE_RATE) {
    st.paused = true;
    st.pauseReason = `bounce_rate_exceeded:${(bounceRate * 100).toFixed(2)}%`;
  }
  return { paused: !!st.paused, reason: st.pauseReason || null, bounceRate, complaintRate };
}

/**
 * Resend Webhook Handler (delivered / opened / clicked / bounced / complained).
 */
function handleResendWebhook(evt, opts = {}) {
  const stateFile = opts.stateFile || DEFAULT_STATE_FILE;
  const st = _loadState(stateFile);
  const type = String((evt && evt.type) || '').toLowerCase();
  const data = (evt && evt.data) || {};
  const msgId = String(data.email_id || data.id || '').trim();
  const toArr = Array.isArray(data.to) ? data.to : (data.to ? [data.to] : []);
  const recipient = String(toArr[0] || '').trim().toLowerCase();
  const meta = (msgId && st.messageIndex && st.messageIndex[msgId]) || null;
  const variant = (meta && meta.variant) || null;

  if (type === 'email.delivered') {
    st.totals.delivered += 1;
    if (variant && st.bandit[variant]) st.bandit[variant].delivered += 1;
  } else if (type === 'email.opened') {
    st.totals.opened += 1;
    if (variant && st.bandit[variant]) st.bandit[variant].opened += 1;
  } else if (type === 'email.clicked') {
    st.totals.clicked += 1;
    if (variant && st.bandit[variant]) st.bandit[variant].clicked += 1;
  } else if (type === 'email.bounced') {
    st.totals.bounced += 1;
    if (variant && st.bandit[variant]) st.bandit[variant].bounced += 1;
    if (recipient) suppressRecipient({ email: recipient, reason: 'bounced' }, opts);
  } else if (type === 'email.complained') {
    st.totals.complained += 1;
    if (variant && st.bandit[variant]) st.bandit[variant].complained += 1;
    if (recipient) suppressRecipient({ email: recipient, reason: 'complained' }, opts);
  }
  const cb = _checkCircuitBreaker(st);
  _saveState(st, stateFile);
  return { ok: true, type, messageId: msgId || null, variant, circuitBreaker: cb };
}

/**
 * Autonomous tick:
 *  - Refreshes live DNS deliverability health
 *  - Discovers top defect-verified prospects & builds live /cert/<domain> queue
 *  - Auto-dispatches compliant opt-in inbound follow-ups (respecting daily cap,
 *    30-day cooldown, suppression list, and bounce/complaint circuit breaker)
 */
async function tick(opts = {}) {
  const nowMs = Number(opts.nowMs || Date.now());
  const stateFile = opts.stateFile || DEFAULT_STATE_FILE;
  const suppFile = opts.suppressionFile || DEFAULT_SUPPRESSION_FILE;
  const dryRun = opts.dryRun === true || (process.env.NODE_ENV === 'test' && !opts.mailer);
  const dailyCap = Math.max(1, Math.min(100, Number(opts.dailyCap || DAILY_CAP_DEFAULT)));
  const st = _loadState(stateFile);
  const cb = _checkCircuitBreaker(st);
  const dnsHealth = await checkDeliverabilityDns({ resolveTxt: opts.resolveTxt, force: !!opts.forceDns });

  const prospects = discoverDefectProspects({
    limit: opts.limit || 30,
    aiwi: opts.aiwi,
    leadsFile: opts.leadsFile,
  });
  st.totals.discovered = prospects.length;
  st.queue = prospects.map((p) => {
    const v = pickBanditVariant(st, { random: opts.random });
    return {
      host: p.host,
      category: p.category,
      score: p.score,
      defects: p.defects,
      optIn: !!p.optIn,
      hasEmail: !!p.email,
      certUrl: p.certUrl,
      fixUrl: p.fixUrl,
      recommendedVariant: v,
    };
  });

  const today = _todayKey(nowMs);
  let sentToday = Number((st.dailyCounts && st.dailyCounts[today]) || 0);
  const dispatched = [];
  const skipped = [];

  let mailer = opts.mailer || null;
  if (!mailer) {
    try { mailer = require('../../src/commerce/transactional-email'); } catch (_) { mailer = null; }
  }
  const mailerReady = !!(mailer && typeof (mailer.sendRaw || mailer.sendEmail) === 'function'
    && (typeof mailer.isConfigured !== 'function' || mailer.isConfigured()));
  const allowCold = String(process.env.OUTREACH_COLD_AUTO_SEND || '') === '1' && dnsHealth.allVerified;

  if (!cb.paused && mailerReady) {
    for (const p of prospects) {
      if (sentToday >= dailyCap) break;
      if (!p.email) continue;
      // Strict Resend AUP safety: only auto-send to opt-in inbound leads unless cold send is explicitly armed + DNS verified
      if (!p.optIn && !allowCold) {
        skipped.push({ host: p.host, reason: 'awaiting_optin_or_dedicated_cold_transport' });
        continue;
      }
      if (isSuppressed(p.email, p.host, { suppressionFile: suppFile })) {
        skipped.push({ host: p.host, reason: 'suppressed' });
        continue;
      }
      const lastEmailMs = Date.parse(st.sentByEmail[p.email] || '') || 0;
      const lastHostMs = Date.parse(st.sentByHost[p.host] || '') || 0;
      if ((lastEmailMs && (nowMs - lastEmailMs) < COOLDOWN_MS) || (lastHostMs && (nowMs - lastHostMs) < COOLDOWN_MS)) {
        skipped.push({ host: p.host, reason: 'cooldown_30d' });
        continue;
      }

      const variant = pickBanditVariant(st, { random: opts.random });
      const msg = buildSurgicalEmail({ prospect: p, email: p.email, variant });
      if (dryRun) {
        dispatched.push({ host: p.host, variant, subject: msg.subject, dryRun: true });
        continue;
      }
      try {
        const sendFn = mailer.sendRaw || mailer.sendEmail;
        const r = await sendFn.call(mailer, {
          to: p.email,
          subject: msg.subject,
          text: msg.text,
          html: msg.html,
          headers: msg.headers,
          direct: true,
          type: 'surgical_audit_outreach',
        });
        if (r && r.ok) {
          const iso = new Date(nowMs).toISOString();
          sentToday += 1;
          st.dailyCounts[today] = sentToday;
          st.sentByEmail[p.email] = iso;
          st.sentByHost[p.host] = iso;
          st.totals.sent += 1;
          if (st.bandit[variant]) st.bandit[variant].sent += 1;
          if (r.messageId) {
            st.messageIndex[r.messageId] = { host: p.host, variant, sentAt: iso };
          }
          st.recentSends.unshift({ host: p.host, variant, provider: r.provider || 'resend', sentAt: iso, optIn: !!p.optIn });
          dispatched.push({ host: p.host, variant, provider: r.provider || 'resend', messageId: r.messageId || null });
        } else {
          skipped.push({ host: p.host, reason: (r && (r.error || r.reason)) || 'send_failed' });
        }
      } catch (err) {
        skipped.push({ host: p.host, reason: String((err && err.message) || err).slice(0, 120) });
      }
    }
  }

  _saveState(st, stateFile);
  return {
    ok: true,
    protocol: PROTOCOL,
    dryRun,
    paused: cb.paused,
    pauseReason: cb.reason || null,
    dns: dnsHealth,
    mailerReady,
    dailyCap,
    sentToday,
    queuedProspects: st.queue.length,
    dispatchedCount: dispatched.length,
    dispatched,
    skippedCount: skipped.length,
    bandit: getBanditSummary(st),
  };
}

function getStatus(opts = {}) {
  const st = _loadState(opts.stateFile || DEFAULT_STATE_FILE);
  const today = _todayKey();
  const cb = _checkCircuitBreaker(st);
  let queued = Array.isArray(st.queue) ? st.queue : [];
  if (queued.length === 0 && !opts.skipLiveDiscover) {
    try {
      queued = discoverDefectProspects({ limit: 15 }).map((p) => ({
        host: p.host,
        category: p.category,
        score: p.score,
        defects: p.defects,
        optIn: !!p.optIn,
        hasEmail: !!p.email,
        certUrl: p.certUrl,
        fixUrl: p.fixUrl,
        recommendedVariant: pickBanditVariant(st),
      }));
    } catch (_) {}
  }
  return {
    ok: true,
    protocol: PROTOCOL,
    paused: cb.paused,
    pauseReason: cb.reason || null,
    bounceRatePct: Number((cb.bounceRate * 100).toFixed(2)),
    complaintRatePct: Number((cb.complaintRate * 100).toFixed(3)),
    dailyCap: DAILY_CAP_DEFAULT,
    sentToday: Number((st.dailyCounts && st.dailyCounts[today]) || 0),
    dns: _dnsCache.result || null,
    totals: st.totals,
    bandit: getBanditSummary(st),
    queuedProspects: queued.slice(0, 15),
    recentSends: (st.recentSends || []).slice(0, 10),
    compliance: {
      rfc8058OneClickUnsubscribe: true,
      cooldownDays: 30,
      coldAutoSendEnabled: String(process.env.OUTREACH_COLD_AUTO_SEND || '') === '1',
      resendAupSafe: true,
    },
    updatedAt: st.updatedAt,
  };
}

module.exports = {
  PROTOCOL,
  VARIANTS,
  checkDeliverabilityDns,
  discoverDefectProspects,
  buildSurgicalEmail,
  pickBanditVariant,
  getBanditSummary,
  computeUnsubToken,
  verifyUnsubToken,
  buildUnsubscribeUrl,
  handleUnsubscribe,
  isSuppressed,
  suppressRecipient,
  signClickToken,
  verifyClickToken,
  recordSignedClick,
  handleResendWebhook,
  tick,
  getStatus,
};
