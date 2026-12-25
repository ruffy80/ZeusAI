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
  { id: 'D', label: 'platinum_congrats_backlink', description: 'Congratulates 90-100/100 brands with free Shadow-DOM Trust Seal' },
]);

const CATEGORY_LEADERS = Object.freeze({
  ai: 'e2b.dev',
  devtools: 'mintlify.com',
  saas: 'semrush.com',
  crypto: 'trezor.io',
  enterprise: 'grafana.com',
  commerce: 'woocommerce.com',
  media: 'wired.com',
  community: 'stripe.com',
});

const PUBLIC_CORP_EMAIL_RE = /\b(security|hello|contact|marketing|seo|growth|press|partnerships|info|team|support|devrel)@([a-z0-9.-]+\.[a-z]{2,24})\b/gi;
const _contactCache = new Map();
const CONTACT_CACHE_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const STAGE2_DELAY_MS = 3 * 24 * 60 * 60 * 1000;
const STAGE3_DELAY_MS = 7 * 24 * 60 * 60 * 1000;

/**
 * ASME/2.0 Precision Need-to-Service Matcher:
 * Maps each domain's exact detected gaps & industry to the highest-converting ZeusAI SKU.
 */
function matchServiceOffer(prospect) {
  const host = _cleanHost(prospect && prospect.host) || 'your-site.com';
  const cat = String((prospect && prospect.category) || 'saas').toLowerCase();
  const score = prospect && prospect.score != null ? Number(prospect.score) : null;
  const defects = Array.isArray(prospect && prospect.defects) ? prospect.defects : [];
  const joined = defects.join(' ').toLowerCase();
  const urlEnc = encodeURIComponent('https://' + host + '/');

  if (score != null && score >= 90) {
    return {
      sku: 'obme:platinum-trust-seal',
      name: 'Verified Platinum Hall of Fame & 1-Line Shadow-DOM Trust Seal (Free)',
      priceLabel: 'Free ($0)',
      pitch: `${host} scored ${score}/100 and qualifies for our Verified Platinum Hall of Fame. Embed our 1-line auto-updating Trust Seal on your footer or GitHub README.`,
      ctaLabel: 'Claim Free Platinum Trust Seal →',
      checkoutUrl: `${APP_URL}/badges?domain=${encodeURIComponent(host)}`,
      isPlatinum: true,
    };
  }
  if (/blocking\s|missing \/llms\.txt|json-ld/.test(joined)) {
    return {
      sku: 'unicorn:ai-fix-pack',
      name: 'AI-Search Readiness & /llms.txt Express Fix Pack',
      priceLabel: '$19 (or -10% BTC)',
      pitch: `Auto-generated /llms.txt, AI-crawler robots.txt rules (OAI-SearchBot, PerplexityBot, Claude-SearchBot), and validated Schema.org JSON-LD ready to drop into ${host}.`,
      ctaLabel: 'Get Ready-to-Deploy Fix Pack →',
      checkoutUrl: `${APP_URL}/checkout/?plan=unicorn%3Aai-fix-pack&url=${urlEnc}`,
      isPlatinum: false,
    };
  }
  if (/hsts|csp|security/.test(joined) || cat === 'crypto' || cat === 'enterprise') {
    return {
      sku: 'unicorn:security-hardening',
      name: 'Cybersecurity & AI-Agent Hardening Pack',
      priceLabel: '$49 (or -10% BTC)',
      pitch: `Production HSTS, strict CSP TrustedHTML headers, and Ed25519 attestation templates engineered for ${host}.`,
      ctaLabel: 'View Security Hardening Suite →',
      checkoutUrl: `${APP_URL}/services?q=security&domain=${encodeURIComponent(host)}`,
      isPlatinum: false,
    };
  }
  if (cat === 'ai' || cat === 'devtools') {
    return {
      sku: 'instant-hosted-agent-starter',
      name: 'Hosted Agent Runtime — Starter',
      priceLabel: '$99/mo (Card / PayPal / BTC -10%)',
      pitch: `Host one AI agent in a runtime workspace with a tool allowlist, usage limits and run-log structure for ${host}; the underlying multi-LLM cascade routes across configured providers, with founding-assisted, operator-reviewed runs.`,
      ctaLabel: 'See Hosted Agent Runtime →',
      checkoutUrl: `${APP_URL}/services/instant-hosted-agent-starter?domain=${encodeURIComponent(host)}`,
      isPlatinum: false,
    };
  }
  return {
    sku: 'unicorn:ai-fix-pack',
    name: 'AI-Search Readiness & Autonomous Growth Pack',
    priceLabel: '$19 (or -10% BTC)',
    pitch: `Complete 12-point AI-Search remediation package + live continuous drift alerts for ${host}.`,
    ctaLabel: 'Unlock Full Remediation Pack →',
    checkoutUrl: `${APP_URL}/checkout/?plan=unicorn%3Aai-fix-pack&url=${urlEnc}`,
    isPlatinum: false,
  };
}

/**
 * ASME/2.0 Public Corporate Contact Discovery (strictly machine-published corporate endpoints only:
 * /.well-known/security.txt, /humans.txt, homepage JSON-LD Organization.email — NEVER personal emails).
 */
async function discoverPublicBusinessContact(rawHost, opts = {}) {
  const host = _cleanHost(rawHost);
  if (!host) return { ok: false, host: null, email: null, source: null };
  const now = Date.now();
  const cached = _contactCache.get(host);
  if (!opts.force && cached && (now - cached.at) < CONTACT_CACHE_TTL_MS) {
    return cached.value;
  }
  const fetchFn = opts.fetchFn || (typeof fetch === 'function' ? fetch : null);
  if (!fetchFn) return { ok: false, host, email: null, source: 'fetch_unavailable' };

  const endpoints = [
    { url: `https://${host}/.well-known/security.txt`, source: 'security_txt' },
    { url: `https://${host}/humans.txt`, source: 'humans_txt' },
    { url: `https://${host}/`, source: 'homepage_jsonld' },
  ];

  const extractRoleEmail = (text, onlyJsonLd = false) => {
    let haystack = String(text || '').slice(0, 120000);
    if (onlyJsonLd) {
      const ldMatches = haystack.match(/<script[^>]+application\/ld\+json[^>]*>[\s\S]*?<\/script>/gi) || [];
      haystack = ldMatches.join('\n');
    }
    if (!haystack) return null;
    PUBLIC_CORP_EMAIL_RE.lastIndex = 0;
    let m;
    while ((m = PUBLIC_CORP_EMAIL_RE.exec(haystack)) !== null) {
      const candidate = _cleanEmail(`${m[1]}@${m[2]}`);
      if (!candidate) continue;
      const mailDomain = candidate.split('@')[1];
      if (mailDomain === host || mailDomain.endsWith('.' + host)) {
        return candidate;
      }
    }
    return null;
  };

  for (const ep of endpoints) {
    try {
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), Number(opts.timeoutMs || 3500));
      try {
        const resp = await fetchFn(ep.url, {
          method: 'GET',
          redirect: 'follow',
          headers: { 'User-Agent': 'ZeusAI-Readiness-Audit/2.0 (+https://zeusai.pro/research/state-of-ai-search)' },
          signal: ctrl.signal,
        });
        if (!resp || !resp.ok) continue;
        const body = await resp.text();
        const found = extractRoleEmail(body, ep.source === 'homepage_jsonld');
        if (found) {
          const val = { ok: true, host, email: found, source: ep.source };
          _contactCache.set(host, { at: now, value: val });
          return val;
        }
      } finally {
        clearTimeout(timer);
      }
    } catch (_) { /* move to next public endpoint */ }
  }
  const emptyVal = { ok: true, host, email: null, source: 'none_published' };
  _contactCache.set(host, { at: now, value: emptyVal });
  return emptyVal;
}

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
      D: { sent: 0, delivered: 0, opened: 0, clicked: 0, converted: 0, bounced: 0, complained: 0 },
    },
    lifecycleByEmail: {},
    discoveredContacts: {},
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
  const v = ['A', 'B', 'C', 'D'].includes(variant) ? variant : 'A';
  const t = target === 'fix' ? 'fix' : (target === 'badges' ? 'badges' : 'cert');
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
    const variant = ['A', 'B', 'C', 'D'].includes(obj.v) ? obj.v : 'A';
    const target = obj.t === 'fix' ? 'fix' : (obj.t === 'badges' ? 'badges' : 'cert');
    const destination = target === 'fix'
      ? `${APP_URL}/checkout/?plan=unicorn%3Aai-fix-pack&url=${encodeURIComponent('https://' + host + '/')}&ref=saoe_${variant}`
      : (target === 'badges'
        ? `${APP_URL}/badges?domain=${encodeURIComponent(host)}&utm_source=outreach&utm_medium=email&utm_campaign=saoe_${variant}`
        : `${APP_URL}/cert/${encodeURIComponent(host)}?utm_source=outreach&utm_medium=email&utm_campaign=saoe_${variant}`);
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
    let platinumAdded = 0;
    for (const row of rows) {
      if (!row || row.status !== 'scanned') continue;
      const host = _cleanHost(row.host);
      if (!host || seenHosts.has(host)) continue;
      const score = Number(row.score);
      if (!Number.isFinite(score)) continue;
      if (score >= 90) {
        if (platinumAdded >= 8) continue;
        seenHosts.add(host);
        platinumAdded += 1;
        prospects.push({
          host,
          label: row.label || host,
          category: row.category || 'saas',
          score,
          defects: [],
          isPlatinum: true,
          severityScore: 42,
          email: null,
          optIn: false,
          source: 'aiwi_platinum_hall_of_fame',
          certUrl: `${APP_URL}/cert/${encodeURIComponent(host)}`,
          fixUrl: `${APP_URL}/badges?domain=${encodeURIComponent(host)}`,
        });
        continue;
      }
      if (score >= 85) continue;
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
      const offer = matchServiceOffer({ host, category: row.category || 'saas', score, defects });
      prospects.push({
        host,
        label: row.label || host,
        category: row.category || 'saas',
        score,
        defects,
        isPlatinum: false,
        matchedSku: offer.sku,
        severityScore,
        email: null,
        optIn: false,
        source: 'aiwi_world_index',
        certUrl: `${APP_URL}/cert/${encodeURIComponent(host)}`,
        fixUrl: offer.checkoutUrl,
      });
    }
  } catch (_) {}

  // 2. Real opt-in inbound leads (from /api/lead, marketing leads & audit-watchlist)
  const leadFiles = opts.leadsFile
    ? [opts.leadsFile]
    : [
      path.join(__dirname, '..', '..', 'data', 'inbound-leads.jsonl'),
      path.join(__dirname, '..', '..', 'data', 'leads', 'inbound-leads.jsonl'),
      path.join(__dirname, '..', '..', 'data', 'marketing', 'leads.jsonl'),
      '/var/www/unicorn/shared/data/inbound-leads.jsonl',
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

  // 2b. Opt-in Audit Watchlist subscribers (audit-watchlist.json)
  const watchlistFile = opts.watchlistFile || path.join(STATE_DIR, 'audit-watchlist.json');
  try {
    if (fs.existsSync(watchlistFile)) {
      const wl = JSON.parse(fs.readFileSync(watchlistFile, 'utf8'));
      const subs = Array.isArray(wl)
        ? wl
        : (Array.isArray(wl && wl.subscribers)
          ? wl.subscribers
          : (Array.isArray(wl && wl.subscriptions)
            ? wl.subscriptions
            : Object.values((wl && wl.items) || {})));
      for (const item of subs) {
        const email = _cleanEmail(item && item.email);
        const host = _cleanHost(item && (item.host || item.domain));
        if (!email || !host || seenInboundEmails.has(email)) continue;
        seenInboundEmails.add(email);
        prospects.push({
          host,
          label: host,
          category: 'audit_watchlist',
          score: Number.isFinite(Number(item.lastScore)) ? Number(item.lastScore) : null,
          defects: ['subscribed to live AI-readiness drift alerts'],
          severityScore: 115,
          email,
          optIn: true,
          source: 'audit_watchlist',
          certUrl: `${APP_URL}/cert/${encodeURIComponent(host)}`,
          fixUrl: `${APP_URL}/checkout/?plan=unicorn%3Aai-fix-pack&url=${encodeURIComponent('https://' + host + '/')}&email=${encodeURIComponent(email)}`,
        });
      }
    }
  } catch (_) {}

  // Prioritize: (1) opt-in leads first, (2) reserved Platinum Hall-of-Fame slots (Variant D),
  // (3) highest-severity defect prospects filling the rest of `limit`.
  const optIns = prospects.filter((p) => p.optIn).sort((a, b) => (b.severityScore || 0) - (a.severityScore || 0));
  const platinums = prospects.filter((p) => !p.optIn && p.isPlatinum).sort((a, b) => (b.score || 0) - (a.score || 0));
  const defects = prospects.filter((p) => !p.optIn && !p.isPlatinum).sort((a, b) => (b.severityScore || 0) - (a.severityScore || 0));
  const platQuota = Math.min(platinums.length, Math.min(6, Math.max(1, Math.floor(limit / 4))));
  const selected = optIns.slice(0, limit);
  const remainingAfterOptIn = Math.max(0, limit - selected.length);
  const defQuota = Math.max(0, remainingAfterOptIn - platQuota);
  selected.push(...defects.slice(0, defQuota));
  selected.push(...platinums.slice(0, Math.max(0, limit - selected.length)));
  if (selected.length < limit) {
    selected.push(...defects.slice(defQuota, defQuota + (limit - selected.length)));
  }
  return selected.slice(0, limit);
}

/**
 * Build short, human, zero-hype value-first outreach email tied to a live /cert/<host> audit,
 * precision-matched to the domain's exact needed ZeusAI service and 3-stage lifecycle step.
 */
function buildSurgicalEmail({ prospect, email, variant = 'A', stage = 1 }) {
  const host = _cleanHost(prospect && prospect.host) || 'your-site.com';
  const score = prospect && prospect.score != null ? Number(prospect.score) : null;
  const cat = String((prospect && prospect.category) || 'saas').toLowerCase();
  const leader = CATEGORY_LEADERS[cat] || 'semrush.com';
  const defects = Array.isArray(prospect && prospect.defects) && prospect.defects.length
    ? prospect.defects.join(', ')
    : 'missing /llms.txt and AI crawler schema';
  const offer = matchServiceOffer(prospect);
  const effectiveVariant = offer.isPlatinum ? 'D' : variant;
  const clkCert = `${APP_URL}/r/o/${signClickToken({ host, variant: effectiveVariant, target: 'cert' })}`;
  const clkFix = `${APP_URL}/r/o/${signClickToken({ host, variant: effectiveVariant, target: offer.isPlatinum ? 'badges' : 'fix' })}`;
  const duelUrl = `${APP_URL}/vs/${encodeURIComponent(host)}-vs-${encodeURIComponent(leader === host ? 'openai.com' : leader)}`;
  const unsubUrl = buildUnsubscribeUrl(email);

  let subject;
  if (offer.isPlatinum || effectiveVariant === 'D') {
    subject = `🏆 ${host} reached Verified Platinum (${score}/100) in our 2026 AI-Search Index`;
  } else if (stage === 2) {
    subject = `${host} vs ${leader}: live ChatGPT & Perplexity visibility duel`;
  } else if (stage === 3) {
    subject = `Final follow-up for ${host}: ${offer.name} (BTC -10% / Card / PayPal)`;
  } else if (effectiveVariant === 'B') {
    subject = `${host}: quick AI crawler visibility check (${defects.split(',')[0]})`;
  } else if (effectiveVariant === 'C' && score != null) {
    subject = `Live AI-Readiness report for ${host} (${score}/100)`;
  } else {
    subject = `Quick fix for ${host} in ChatGPT & Perplexity search`;
  }

  const scoreLine = score != null ? `Current live score: ${score}/100.` : 'Live audit report ready.';
  let bodyLines;
  if (offer.isPlatinum || effectiveVariant === 'D') {
    bodyLines = [
      `Hi ${host} team,`,
      '',
      `Congrats — ${host} scored ${score}/100 in our 2026 State of AI-Search Readiness Index (313 live domains) and is featured in our Verified Platinum Hall of Fame.`,
      '',
      `Live certificate: ${clkCert}`,
      `Free 1-line auto-updating Trust Seal for your footer or GitHub README: ${clkFix}`,
      '',
      `Best,`,
      `Ionut · ZeusAI (${APP_URL})`,
      '',
      `Unsubscribe in 1 click: ${unsubUrl}`,
    ];
  } else if (stage === 2) {
    bodyLines = [
      `Hi ${host} team,`,
      '',
      `Following up on your AI-search audit (${scoreLine}) — we generated a live head-to-head comparison against category leader ${leader}:`,
      duelUrl,
      '',
      `Recommended service matched to ${host}'s gaps (${defects}): ${offer.name} (${offer.priceLabel})`,
      clkFix,
      '',
      `Best,`,
      `Ionut · ZeusAI (${APP_URL})`,
      '',
      `Unsubscribe in 1 click: ${unsubUrl}`,
    ];
  } else if (stage === 3) {
    bodyLines = [
      `Hi ${host} team,`,
      '',
      `Quick final note — if you want to close ${host}'s AI-search gaps (${defects}) automatically without manual engineering hours, our ${offer.name} delivers ready-to-deploy files with instant cryptographic receipts:`,
      clkFix,
      `Multi-rail checkout: Card, PayPal, NOWPayments, or Bitcoin (-10% instant discount).`,
      '',
      `Live report: ${clkCert}`,
      '',
      `Best,`,
      `Ionut · ZeusAI (${APP_URL})`,
      '',
      `Unsubscribe in 1 click: ${unsubUrl}`,
    ];
  } else {
    bodyLines = [
      `Hi ${host} team,`,
      '',
      `I ran a live AI-search readiness check on ${host} and noticed: ${defects}.`,
      scoreLine,
      '',
      `You can inspect the full live breakdown (free, no login required) here:`,
      clkCert,
      '',
      `Matched solution for ${host}: ${offer.name} (${offer.priceLabel}) — ${offer.pitch}`,
      clkFix,
      '',
      `Best,`,
      `Ionut · ZeusAI (${APP_URL})`,
      '',
      `Unsubscribe in 1 click: ${unsubUrl}`,
    ];
  }
  const text = bodyLines.join('\n');

  const html = `<div style="font-family:-apple-system,Segoe UI,Roboto,sans-serif;max-width:560px;margin:0 auto;color:#0f172a;line-height:1.55;font-size:14.5px">`
    + `<p>Hi <strong>${_esc(host)}</strong> team,</p>`
    + (offer.isPlatinum
      ? `<p>Congrats — <strong>${_esc(host)}</strong> scored <strong>${_esc(score)}/100</strong> in our 2026 State of AI-Search Readiness Index and is featured in our Verified Platinum Hall of Fame.</p>`
      : `<p>I ran a live AI-search visibility check on <strong>${_esc(host)}</strong> and spotted a concrete gap: <strong>${_esc(defects)}</strong>. ${_esc(scoreLine)}</p>`)
    + (stage === 2 ? `<p>Live head-to-head comparison vs category leader <strong>${_esc(leader)}</strong>: <a href="${_esc(duelUrl)}" style="color:#0369a1">${_esc(duelUrl)}</a></p>` : '')
    + `<p style="margin:18px 0"><a href="${_esc(clkCert)}" style="display:inline-block;background:#0b1020;color:#00ffa3;padding:10px 16px;border-radius:8px;font-weight:700;text-decoration:none">View Live Report for ${_esc(host)} →</a></p>`
    + `<p><strong>Matched for ${_esc(host)}:</strong> ${_esc(offer.name)} (${_esc(offer.priceLabel)}) — ${_esc(offer.pitch)} <a href="${_esc(clkFix)}" style="color:#0369a1;font-weight:700">${_esc(offer.ctaLabel)}</a></p>`
    + `<p style="margin-top:20px;color:#475569">— Ionut · <a href="${_esc(APP_URL)}" style="color:#0369a1">${_esc(DOMAIN)}</a></p>`
    + `<p style="margin-top:18px;font-size:11.5px;color:#94a3b8">You can opt out anytime with <a href="${_esc(unsubUrl)}" style="color:#64748b">1-click unsubscribe</a>.</p>`
    + `</div>`;

  return {
    variant: effectiveVariant,
    stage,
    matchedService: offer,
    subject,
    text,
    html,
    headers: {
      'List-Unsubscribe': `<${unsubUrl}>`,
      'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click',
    },
    certClickUrl: clkCert,
    fixClickUrl: clkFix,
    duelUrl,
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
    watchlistFile: opts.watchlistFile,
  });

  // Autonomous Public Corporate Contact Enrichment (strictly public security.txt / humans.txt / JSON-LD)
  if (!st.discoveredContacts || typeof st.discoveredContacts !== 'object') st.discoveredContacts = {};
  const shouldEnrich = opts.enrichContacts !== false
    && ((!dryRun && process.env.NODE_ENV !== 'test') || typeof opts.fetchFn === 'function');
  const enrichLimit = Math.max(0, Math.min(10, Number(opts.enrichLimit != null ? opts.enrichLimit : 5)));
  let enrichedThisTick = 0;
  for (const p of prospects) {
    if (p.email) continue;
    const cached = st.discoveredContacts[p.host];
    const cachedFresh = cached && cached.checkedAt && (nowMs - (Date.parse(cached.checkedAt) || 0)) < CONTACT_CACHE_TTL_MS;
    if (cachedFresh) {
      if (cached.email) {
        p.email = cached.email;
        p.contactSource = cached.source || 'cached_public';
      }
      continue;
    }
    if (shouldEnrich && enrichedThisTick < enrichLimit) {
      enrichedThisTick += 1;
      try {
        const found = await discoverPublicBusinessContact(p.host, {
          force: true,
          fetchFn: opts.fetchFn,
          timeoutMs: opts.enrichTimeoutMs || 3000,
        });
        st.discoveredContacts[p.host] = {
          email: (found && found.email) || null,
          source: (found && found.source) || 'none_published',
          checkedAt: new Date(nowMs).toISOString(),
        };
        if (found && found.email) {
          p.email = found.email;
          p.contactSource = found.source;
        }
      } catch (_) {}
    }
  }
  const contactKeys = Object.keys(st.discoveredContacts);
  if (contactKeys.length > 500) {
    for (const oldKey of contactKeys.slice(0, contactKeys.length - 500)) delete st.discoveredContacts[oldKey];
  }

  st.totals.discovered = prospects.length;
  st.queue = prospects.map((p) => {
    const offer = matchServiceOffer(p);
    const v = offer.isPlatinum ? 'D' : pickBanditVariant(st, { random: opts.random });
    return {
      host: p.host,
      category: p.category,
      score: p.score,
      defects: p.defects,
      isPlatinum: !!offer.isPlatinum,
      matchedSku: offer.sku,
      optIn: !!p.optIn,
      hasEmail: !!p.email,
      contactSource: p.contactSource || (p.optIn ? p.source : null),
      certUrl: p.certUrl,
      fixUrl: offer.checkoutUrl,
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
      const lc = (st.lifecycleByEmail && st.lifecycleByEmail[p.email]) || { stage: 0, lastSentMs: 0 };
      let nextStage = 1;
      if (p.optIn && lc.stage > 0) {
        if (lc.stage === 1 && (nowMs - lc.lastSentMs) >= STAGE2_DELAY_MS) {
          nextStage = 2;
        } else if (lc.stage === 2 && (nowMs - lc.lastSentMs) >= STAGE3_DELAY_MS) {
          nextStage = 3;
        } else {
          skipped.push({ host: p.host, reason: lc.stage >= 3 ? 'lifecycle_complete' : 'lifecycle_wait' });
          continue;
        }
      } else if ((lastEmailMs && (nowMs - lastEmailMs) < COOLDOWN_MS) || (lastHostMs && (nowMs - lastHostMs) < COOLDOWN_MS)) {
        skipped.push({ host: p.host, reason: 'cooldown_30d' });
        continue;
      }

      const variant = pickBanditVariant(st, { random: opts.random });
      const msg = buildSurgicalEmail({ prospect: p, email: p.email, variant, stage: nextStage });
      if (dryRun) {
        dispatched.push({ host: p.host, variant: msg.variant, stage: nextStage, matchedSku: msg.matchedService.sku, subject: msg.subject, dryRun: true });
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
          category: 'outreach', // Resend quota is transactional-only; outreach routes outside Resend
        });
        if (r && r.ok) {
          const iso = new Date(nowMs).toISOString();
          sentToday += 1;
          st.dailyCounts[today] = sentToday;
          st.sentByEmail[p.email] = iso;
          st.sentByHost[p.host] = iso;
          if (!st.lifecycleByEmail) st.lifecycleByEmail = {};
          st.lifecycleByEmail[p.email] = { stage: nextStage, lastSentMs: nowMs, host: p.host, matchedSku: msg.matchedService.sku };
          st.totals.sent += 1;
          if (st.bandit[msg.variant]) st.bandit[msg.variant].sent += 1;
          if (r.messageId) {
            st.messageIndex[r.messageId] = { host: p.host, variant: msg.variant, stage: nextStage, sentAt: iso };
          }
          st.recentSends.unshift({ host: p.host, variant: msg.variant, stage: nextStage, matchedSku: msg.matchedService.sku, provider: r.provider || 'resend', sentAt: iso, optIn: !!p.optIn });
          dispatched.push({ host: p.host, variant: msg.variant, stage: nextStage, matchedSku: msg.matchedService.sku, provider: r.provider || 'resend', messageId: r.messageId || null });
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
    enrichedThisTick,
    enrichedPublicContactsCount: Object.values(st.discoveredContacts || {}).filter((c) => c && c.email).length,
    platinumQueuedCount: st.queue.filter((q) => q && q.isPlatinum).length,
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
      queued = discoverDefectProspects({ limit: 15 }).map((p) => {
        const offer = matchServiceOffer(p);
        return {
          host: p.host,
          category: p.category,
          score: p.score,
          defects: p.defects,
          isPlatinum: !!offer.isPlatinum,
          matchedSku: offer.sku,
          optIn: !!p.optIn,
          hasEmail: !!p.email,
          contactSource: p.contactSource || (p.optIn ? p.source : null),
          certUrl: p.certUrl,
          fixUrl: offer.checkoutUrl,
          recommendedVariant: offer.isPlatinum ? 'D' : pickBanditVariant(st),
        };
      });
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
    enrichedPublicContactsCount: Object.values(st.discoveredContacts || {}).filter((c) => c && c.email).length,
    platinumQueuedCount: queued.filter((q) => q && q.isPlatinum).length,
    optInLifecycleCount: Object.keys(st.lifecycleByEmail || {}).length,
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
  CATEGORY_LEADERS,
  checkDeliverabilityDns,
  discoverDefectProspects,
  discoverPublicBusinessContact,
  matchServiceOffer,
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
