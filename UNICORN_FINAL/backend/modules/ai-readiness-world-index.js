// =====================================================================
// OWNERSHIP: Acest fișier este proprietatea exclusivă a lui Vladoi Ionut
// Email: vladoi_ionut@yahoo.com
// BTC Address: bc1q4f7e66z87mdfj56kz0dj5hvcnpmh0qh4wuv22e
// Protocol: AIWI/1.0 — Autonomous Global AI-Readiness World Index & Seismograph
// Orice copiere, modificare sau distribuție neautorizată este interzisă.
// =====================================================================

'use strict';

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const PROTOCOL = 'AIWI/1.0';
const APP_ROOT = path.resolve(__dirname, '..', '..');
const DOMAIN = (process.env.PUBLIC_APP_URL || 'https://zeusai.pro')
  .replace(/^['"]|['"]$/g, '')
  .replace(/\/+$/, '');

const SEED_RESCAN_TTL_MS = 24 * 60 * 60 * 1000;
const COMMUNITY_RESCAN_TTL_MS = 48 * 60 * 60 * 1000;
const HISTORY_UNCHANGED_INTERVAL_MS = 6 * 60 * 60 * 1000;
const MAX_HISTORY_PER_DOMAIN = 30;
const MAX_MOVERS = 200;
const PROMOTION_MIN_DEMAND = 2;
const MAX_PROMOTED_COMMUNITY = 150;
const BACKOFF_SCHEDULE_MS = [
  6 * 60 * 60 * 1000,
  24 * 60 * 60 * 1000,
  72 * 60 * 60 * 1000,
  7 * 24 * 60 * 60 * 1000,
];

// 64 curated public global leaders across 7 industries (ZERO Stripe, ZERO synthetic scores)
const SEED_DOMAINS = [
  // AI & Frontier Labs (12)
  { host: 'zeusai.pro', label: 'ZeusAI', category: 'ai' },
  { host: 'openai.com', label: 'OpenAI', category: 'ai' },
  { host: 'anthropic.com', label: 'Anthropic', category: 'ai' },
  { host: 'perplexity.ai', label: 'Perplexity', category: 'ai' },
  { host: 'huggingface.co', label: 'Hugging Face', category: 'ai' },
  { host: 'mistral.ai', label: 'Mistral AI', category: 'ai' },
  { host: 'deepmind.google', label: 'Google DeepMind', category: 'ai' },
  { host: 'x.ai', label: 'xAI', category: 'ai' },
  { host: 'cohere.com', label: 'Cohere', category: 'ai' },
  { host: 'replicate.com', label: 'Replicate', category: 'ai' },
  { host: 'together.ai', label: 'Together AI', category: 'ai' },
  { host: 'cursor.com', label: 'Cursor', category: 'ai' },
  // DevTools & Cloud Infrastructure (12)
  { host: 'github.com', label: 'GitHub', category: 'devtools' },
  { host: 'vercel.com', label: 'Vercel', category: 'devtools' },
  { host: 'cloudflare.com', label: 'Cloudflare', category: 'devtools' },
  { host: 'supabase.com', label: 'Supabase', category: 'devtools' },
  { host: 'linear.app', label: 'Linear', category: 'devtools' },
  { host: 'netlify.com', label: 'Netlify', category: 'devtools' },
  { host: 'gitlab.com', label: 'GitLab', category: 'devtools' },
  { host: 'docker.com', label: 'Docker', category: 'devtools' },
  { host: 'railway.com', label: 'Railway', category: 'devtools' },
  { host: 'render.com', label: 'Render', category: 'devtools' },
  { host: 'fly.io', label: 'Fly.io', category: 'devtools' },
  { host: 'postman.com', label: 'Postman', category: 'devtools' },
  // Global SaaS & Productivity (10)
  { host: 'notion.so', label: 'Notion', category: 'saas' },
  { host: 'figma.com', label: 'Figma', category: 'saas' },
  { host: 'slack.com', label: 'Slack', category: 'saas' },
  { host: 'hubspot.com', label: 'HubSpot', category: 'saas' },
  { host: 'atlassian.com', label: 'Atlassian', category: 'saas' },
  { host: 'zoom.us', label: 'Zoom', category: 'saas' },
  { host: 'canva.com', label: 'Canva', category: 'saas' },
  { host: 'airtable.com', label: 'Airtable', category: 'saas' },
  { host: 'miro.com', label: 'Miro', category: 'saas' },
  { host: 'webflow.com', label: 'Webflow', category: 'saas' },
  // Commerce & Digital Marketplaces (8 — ZERO Stripe)
  { host: 'shopify.com', label: 'Shopify', category: 'commerce' },
  { host: 'paypal.com', label: 'PayPal', category: 'commerce' },
  { host: 'gumroad.com', label: 'Gumroad', category: 'commerce' },
  { host: 'etsy.com', label: 'Etsy', category: 'commerce' },
  { host: 'ebay.com', label: 'eBay', category: 'commerce' },
  { host: 'woocommerce.com', label: 'WooCommerce', category: 'commerce' },
  { host: 'lemonsqueezy.com', label: 'Lemon Squeezy', category: 'commerce' },
  { host: 'bigcommerce.com', label: 'BigCommerce', category: 'commerce' },
  // Enterprise Cloud & Data (10)
  { host: 'salesforce.com', label: 'Salesforce', category: 'enterprise' },
  { host: 'datadoghq.com', label: 'Datadog', category: 'enterprise' },
  { host: 'snowflake.com', label: 'Snowflake', category: 'enterprise' },
  { host: 'mongodb.com', label: 'MongoDB', category: 'enterprise' },
  { host: 'twilio.com', label: 'Twilio', category: 'enterprise' },
  { host: 'elastic.co', label: 'Elastic', category: 'enterprise' },
  { host: 'grafana.com', label: 'Grafana', category: 'enterprise' },
  { host: 'confluent.io', label: 'Confluent', category: 'enterprise' },
  { host: 'hashicorp.com', label: 'HashiCorp', category: 'enterprise' },
  { host: 'okta.com', label: 'Okta', category: 'enterprise' },
  // Crypto & Sovereign Web3 Rails (6)
  { host: 'bitcoin.org', label: 'Bitcoin.org', category: 'crypto' },
  { host: 'ethereum.org', label: 'Ethereum.org', category: 'crypto' },
  { host: 'coinbase.com', label: 'Coinbase', category: 'crypto' },
  { host: 'kraken.com', label: 'Kraken', category: 'crypto' },
  { host: 'coingecko.com', label: 'CoinGecko', category: 'crypto' },
  { host: 'nowpayments.io', label: 'NOWPayments', category: 'crypto' },
  // Tech Media & Builder Hubs (6)
  { host: 'ycombinator.com', label: 'Y Combinator', category: 'media' },
  { host: 'techcrunch.com', label: 'TechCrunch', category: 'media' },
  { host: 'wired.com', label: 'WIRED', category: 'media' },
  { host: 'stackoverflow.com', label: 'Stack Overflow', category: 'media' },
  { host: 'producthunt.com', label: 'Product Hunt', category: 'media' },
  { host: 'theverge.com', label: 'The Verge', category: 'media' },
];

const _baseSeedHosts = new Set(SEED_DOMAINS.map((d) => d.host));
try {
  const { EXPANDED_SEED_DOMAINS } = require('./world-index-500-seeds');
  for (const item of EXPANDED_SEED_DOMAINS || []) {
    if (item && item.host && !_baseSeedHosts.has(item.host)) {
      _baseSeedHosts.add(item.host);
      SEED_DOMAINS.push(item);
    }
  }
} catch (_) {}

const SEED_MAP = new Map(SEED_DOMAINS.map((d) => [d.host, d]));

const _expandedBattlePairs = (() => {
  try {
    const { EXPANDED_BATTLE_PAIRS } = require('./world-index-500-seeds');
    return Array.isArray(EXPANDED_BATTLE_PAIRS) ? EXPANDED_BATTLE_PAIRS : [];
  } catch (_) {
    return [];
  }
})();

const CURATED_BATTLE_PAIRS = Object.freeze([
  ['zeusai.pro', 'openai.com'],
  ['zeusai.pro', 'anthropic.com'],
  ['openai.com', 'anthropic.com'],
  ['openai.com', 'perplexity.ai'],
  ['anthropic.com', 'mistral.ai'],
  ['perplexity.ai', 'huggingface.co'],
  ['vercel.com', 'cloudflare.com'],
  ['vercel.com', 'netlify.com'],
  ['github.com', 'huggingface.co'],
  ['github.com', 'gitlab.com'],
  ['supabase.com', 'mongodb.com'],
  ['notion.so', 'linear.app'],
  ['figma.com', 'canva.com'],
  ['slack.com', 'zoom.us'],
  ['shopify.com', 'paypal.com'],
  ['salesforce.com', 'hubspot.com'],
  ['datadoghq.com', 'snowflake.com'],
  ['ycombinator.com', 'techcrunch.com'],
  ..._expandedBattlePairs,
]);

function resolveDataDir() {
  const dir = process.env.AIWI_DATA_DIR
    || process.env.ACME_DATA_DIR
    || (process.env.ZEUS_STATE_DIR ? path.join(process.env.ZEUS_STATE_DIR, 'client-magnet') : null)
    || path.join(APP_ROOT, 'data', 'client-magnet');
  try { fs.mkdirSync(dir, { recursive: true }); } catch (_) {}
  return dir;
}

function escXml(s) {
  return String(s == null ? '' : s)
    .replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g, '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function sleepMs(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

// Canonical host for index keying: one site = one entry. Strips scheme,
// path and a leading "www." so zeusai.pro and www.zeusai.pro (same site,
// separate raw-host scans) can no longer appear as two leaderboard rows
// with diverging scores.
function canonicalHost(raw) {
  const h = String(raw || '').trim().toLowerCase().replace(/^https?:\/\//, '').split('/')[0];
  return h.startsWith('www.') ? h.slice(4) : h;
}

// Score integrity: a scan score is DEFINED as round(passed/total * 100)
// over its own check counts — the only formula the live scanner produces
// (12/12 = 100, 11/12 = 92, 10/12 = 83; a value like 97 cannot occur).
// A persisted score that disagrees with its own passed/total counts came
// from a stale or divergent store (older scanner generation or another
// process's state file) and must never be displayed: derive it from the
// counts instead, so every surface shows the score its checks prove.
function deriveScore(score, passedCount, checksTotal) {
  const passed = Number(passedCount);
  const total = Number(checksTotal);
  if (Number.isFinite(passed) && Number.isFinite(total) && total > 0 && passed >= 0) {
    return Math.round((Math.min(passed, total) / total) * 100);
  }
  const s = Number(score);
  return Number.isFinite(s) ? s : null;
}

function toHistoryPoint(entry) {
  const derived = deriveScore(entry.score, entry.passedCount, entry.checksTotal);
  return {
    at: entry.scannedAt || new Date().toISOString(),
    score: derived == null ? Number(entry.score || 0) : derived,
    passed: Number(entry.passedCount || 0),
    llms: Boolean(entry.hasLlmsTxt),
    jsonLd: Boolean(entry.hasJsonLd),
    hsts: Boolean(entry.hasHsts),
    csp: Boolean(entry.hasCsp),
    botsBlocked: Array.isArray(entry.aiBotsBlocked)
      ? entry.aiBotsBlocked.map((b) => String(b).toLowerCase()).sort()
      : [],
  };
}

function mergeHistoryArrays(h1, h2) {
  const byAt = new Map();
  for (const pt of [...(Array.isArray(h1) ? h1 : []), ...(Array.isArray(h2) ? h2 : [])]) {
    if (pt && pt.at) byAt.set(String(pt.at), pt);
  }
  const sorted = Array.from(byAt.values()).sort((a, b) => String(a.at).localeCompare(String(b.at)));
  return sorted.length > MAX_HISTORY_PER_DOMAIN
    ? sorted.slice(sorted.length - MAX_HISTORY_PER_DOMAIN)
    : sorted;
}

function detectMoverEvent(prev, next) {
  // Zero fabrication: first-time scan NEVER creates a mover event
  if (!prev || prev.status !== 'scanned' || typeof prev.score !== 'number') return null;
  if (!next || next.status !== 'scanned' || typeof next.score !== 'number') return null;
  if (!next.scannedAt || (prev.scannedAt && String(next.scannedAt) <= String(prev.scannedAt))) return null;

  const fromScore = Number(prev.score);
  const toScore = Number(next.score);
  const delta = toScore - fromScore;

  const prevBots = Array.isArray(prev.aiBotsBlocked) ? prev.aiBotsBlocked.map((b) => String(b).toLowerCase()) : [];
  const nextBots = Array.isArray(next.aiBotsBlocked) ? next.aiBotsBlocked.map((b) => String(b).toLowerCase()) : [];
  const prevBotSet = new Set(prevBots);
  const nextBotSet = new Set(nextBots);
  const newlyBlockedBots = nextBots.filter((b) => !prevBotSet.has(b)).sort();
  const newlyUnblockedBots = prevBots.filter((b) => !nextBotSet.has(b)).sort();

  const signals = [];
  if (prev.hasLlmsTxt === true && next.hasLlmsTxt === false) signals.push('llms_txt_broken');
  if (prev.hasLlmsTxt === false && next.hasLlmsTxt === true) signals.push('llms_txt_added');
  if (newlyBlockedBots.length > 0) signals.push('ai_bots_newly_blocked');
  if (newlyUnblockedBots.length > 0) signals.push('ai_bots_unblocked');
  if (prev.hasHsts === true && next.hasHsts === false) signals.push('hsts_dropped');
  if (prev.hasHsts === false && next.hasHsts === true) signals.push('hsts_added');
  if (prev.hasCsp === true && next.hasCsp === false) signals.push('csp_dropped');
  if (prev.hasCsp === false && next.hasCsp === true) signals.push('csp_added');
  if (prev.hasJsonLd === true && next.hasJsonLd === false) signals.push('jsonld_dropped');
  if (prev.hasJsonLd === false && next.hasJsonLd === true) signals.push('jsonld_added');

  if (delta === 0 && signals.length === 0) return null;

  const prevGaps = new Set(Array.isArray(prev.gapIds) ? prev.gapIds : []);
  const nextGaps = new Set(Array.isArray(next.gapIds) ? next.gapIds : []);
  const brokenCheckIds = Array.isArray(prev.gapIds) ? Array.from(nextGaps).filter((id) => !prevGaps.has(id)) : [];
  const fixedCheckIds = Array.isArray(prev.gapIds) ? Array.from(prevGaps).filter((id) => !nextGaps.has(id)) : [];

  const hasRegSig = signals.some((s) => /broken|blocked|dropped/.test(s)) || delta < 0;
  const hasImpSig = signals.some((s) => /added|unblocked/.test(s)) || delta > 0;
  const direction = (hasRegSig && hasImpSig) ? 'mixed' : (hasRegSig ? 'regression' : 'improvement');
  const severity = (signals.includes('llms_txt_broken') || signals.includes('ai_bots_newly_blocked') || delta <= -16)
    ? 'critical'
    : ((Math.abs(delta) >= 8 || signals.includes('hsts_dropped') || signals.includes('csp_dropped')) ? 'high' : 'medium');

  const sigLabels = [];
  if (signals.includes('llms_txt_broken')) sigLabels.push('lost /llms.txt');
  if (signals.includes('llms_txt_added')) sigLabels.push('published /llms.txt');
  if (newlyBlockedBots.length) sigLabels.push(`blocked ${newlyBlockedBots.join(', ')}`);
  if (newlyUnblockedBots.length) sigLabels.push(`unblocked ${newlyUnblockedBots.join(', ')}`);
  if (signals.includes('hsts_dropped')) sigLabels.push('dropped HSTS');
  if (signals.includes('csp_dropped')) sigLabels.push('dropped CSP');
  if (signals.includes('jsonld_added')) sigLabels.push('added JSON-LD');
  if (signals.includes('jsonld_dropped')) sigLabels.push('dropped JSON-LD');

  const verb = delta < 0 ? `dropped ${delta} pts` : (delta > 0 ? `gained +${delta} pts` : 'changed AI signals');
  const headline = `${next.host} ${verb} (${fromScore}→${toScore})${sigLabels.length ? `: ${sigLabels.join(', ')}` : ''}`;
  const id = 'mv_' + crypto
    .createHash('sha256')
    .update(`${next.host}|${next.scannedAt}|${delta}|${signals.join(',')}`)
    .digest('hex')
    .slice(0, 14);

  return {
    id,
    host: next.host,
    label: next.label || next.host,
    category: next.category || 'community',
    direction,
    severity,
    fromScore,
    toScore,
    delta,
    fromScannedAt: prev.scannedAt || null,
    toScannedAt: next.scannedAt,
    signals,
    newlyBlockedBots,
    newlyUnblockedBots,
    brokenCheckIds,
    fixedCheckIds,
    headline,
    reportUrl: `${DOMAIN}/audit/${encodeURIComponent(next.host)}`,
    vsZeusUrl: next.host === 'zeusai.pro'
      ? `${DOMAIN}/index/ai-readiness`
      : `${DOMAIN}/vs/zeusai.pro-vs-${encodeURIComponent(next.host)}`,
    ogCardUrl: `${DOMAIN}/api/og/audit-card.svg?domain=${encodeURIComponent(next.host)}`,
  };
}

class AiReadinessWorldIndex {
  constructor() {
    this.protocol = PROTOCOL;
    this.startedAt = new Date().toISOString();
    this.entries = new Map(); // host -> persisted summary with history[]
    this.movers = []; // newest first, capped at MAX_MOVERS
    this.moverIds = new Set();
    this._interestThrottle = new Map(); // host -> lastHitMs
    this._lastSig = '';
    this._lastMoversSig = '';
    this.inFlight = false;
    this.ticksRun = 0;
    this.lastTickAt = null;
    this.lastTickResult = null;
    this._syncFromDisk();
    this._syncMoversFromDisk();
  }

  _indexPath() {
    return path.join(resolveDataDir(), 'world-index.json');
  }

  _moversPath() {
    return path.join(resolveDataDir(), 'world-index-movers.jsonl');
  }

  _syncFromDisk({ mergeMode = false } = {}) {
    try {
      const p = this._indexPath();
      if (!fs.existsSync(p)) return;
      const st = fs.statSync(p);
      const sig = `${p}:${st.mtimeMs}:${st.size}`;
      if (!mergeMode && sig === this._lastSig) return;
      this._lastSig = sig;
      const raw = JSON.parse(fs.readFileSync(p, 'utf8'));
      const list = Array.isArray(raw && raw.entries) ? raw.entries : [];
      for (const item of list) {
        if (!item || !item.host) continue;
        const h = String(item.host).toLowerCase();
        const existing = this.entries.get(h);
        if (!existing || !mergeMode) {
          this.entries.set(h, item);
        } else {
          const newer = String(item.scannedAt || '') > String(existing.scannedAt || '') ? item : existing;
          const older = newer === item ? existing : item;
          this.entries.set(h, {
            ...newer,
            history: mergeHistoryArrays(older.history, newer.history),
            demandHits: Math.max(Number(existing.demandHits || 0), Number(item.demandHits || 0)),
            scanCount: Math.max(Number(existing.scanCount || 0), Number(item.scanCount || 0)),
            promoted: Boolean(existing.promoted || item.promoted),
            promotedAt: existing.promotedAt || item.promotedAt || null,
          });
        }
      }
    } catch (_) {}
  }

  _syncMoversFromDisk() {
    try {
      const p = this._moversPath();
      if (!fs.existsSync(p)) return;
      const st = fs.statSync(p);
      const sig = `${p}:${st.mtimeMs}:${st.size}`;
      if (sig === this._lastMoversSig) return;
      this._lastMoversSig = sig;
      const lines = fs.readFileSync(p, 'utf8').split('\n').filter(Boolean);
      const byId = new Map();
      for (const line of lines) {
        try {
          const mv = JSON.parse(line);
          if (mv && mv.id && mv.host) byId.set(mv.id, mv);
        } catch (_) {}
      }
      const list = Array.from(byId.values())
        .sort((a, b) => String(b.toScannedAt || '').localeCompare(String(a.toScannedAt || '')))
        .slice(0, MAX_MOVERS);
      this.movers = list;
      this.moverIds = new Set(list.map((m) => m.id));
    } catch (_) {}
  }

  _appendMover(mover) {
    if (!mover || !mover.id || this.moverIds.has(mover.id)) return;
    this.moverIds.add(mover.id);
    this.movers.unshift(mover);
    if (this.movers.length > MAX_MOVERS) {
      const removed = this.movers.pop();
      if (removed) this.moverIds.delete(removed.id);
    }
    try {
      const p = this._moversPath();
      fs.appendFileSync(p, JSON.stringify(mover) + '\n', 'utf8');
      const st = fs.statSync(p);
      this._lastMoversSig = `${p}:${st.mtimeMs}:${st.size}`;
    } catch (_) {}
  }

  _compactMoversIfOversized() {
    try {
      const p = this._moversPath();
      if (!fs.existsSync(p)) return;
      const lines = fs.readFileSync(p, 'utf8').split('\n').filter(Boolean);
      if (lines.length <= 1000) return;
      this._syncMoversFromDisk();
      const tmp = `${p}.tmp.${process.pid}.${Date.now()}`;
      const body = this.movers.slice(0, MAX_MOVERS).reverse().map((m) => JSON.stringify(m)).join('\n') + '\n';
      fs.writeFileSync(tmp, body, 'utf8');
      fs.renameSync(tmp, p);
      const st = fs.statSync(p);
      this._lastMoversSig = `${p}:${st.mtimeMs}:${st.size}`;
    } catch (_) {}
  }

  _persistToDisk() {
    try {
      this._syncFromDisk({ mergeMode: true });
      const p = this._indexPath();
      const tmp = `${p}.tmp.${process.pid}.${Date.now()}`;
      const payload = {
        protocol: PROTOCOL,
        updatedAt: new Date().toISOString(),
        entries: Array.from(this.entries.values()),
      };
      fs.writeFileSync(tmp, JSON.stringify(payload, null, 2), 'utf8');
      fs.renameSync(tmp, p);
      const st = fs.statSync(p);
      this._lastSig = `${p}:${st.mtimeMs}:${st.size}`;
    } catch (_) {}
  }

  _getAcme() {
    try {
      return require('./autonomous-client-magnet');
    } catch (_) {
      return null;
    }
  }

  _toSummaryFromAudit(audit) {
    if (!audit || !audit.host) return null;
    const host = canonicalHost(audit.host);
    const seed = SEED_MAP.get(host);
    const gaps = Array.isArray(audit.detectedGaps) ? audit.detectedGaps : [];
    const gapIds = Array.from(new Set(gaps.map((g) => String(g.id || '').toLowerCase()).filter(Boolean))).sort();
    const gapSet = new Set(gapIds);
    const hasLlmsTxt = !gapSet.has('llms_txt_present');
    const hasJsonLd = !gapSet.has('structured_jsonld');
    const hasHsts = !gapSet.has('security_hsts');
    const hasCsp = !gapSet.has('security_csp');
    const aiBotsBlocked = Array.isArray(audit.aiBotsBlocked)
      ? audit.aiBotsBlocked.map((b) => String(b).toLowerCase()).sort()
      : [];
    return {
      host,
      label: seed ? seed.label : (audit.title ? String(audit.title).slice(0, 48) : host),
      category: seed ? seed.category : 'community',
      isSeed: Boolean(seed),
      status: 'scanned',
      score: deriveScore(audit.score, audit.passedCount, audit.checksTotal || 12),
      passedCount: Number(audit.passedCount || 0),
      checksTotal: Number(audit.checksTotal || 12),
      gapsCount: gaps.length,
      gapIds,
      topGap: gaps[0] ? String(gaps[0].issue || gaps[0].id) : null,
      hasLlmsTxt,
      hasJsonLd,
      hasHsts,
      hasCsp,
      aiBotsBlocked,
      previousScore: null,
      scoreDelta: 0,
      lastChangedAt: null,
      scanCount: 1,
      demandHits: 0,
      lastRequestedAt: null,
      promoted: false,
      promotedAt: null,
      consecutiveFailures: 0,
      backoffUntil: null,
      scannedAt: audit.scannedAt || new Date().toISOString(),
      history: [],
      reportUrl: `${DOMAIN}/audit/${encodeURIComponent(host)}`,
      badgeUrl: `${DOMAIN}/api/magnet/badge?domain=${encodeURIComponent(host)}`,
      ogCardUrl: `${DOMAIN}/api/og/audit-card.svg?domain=${encodeURIComponent(host)}`,
      duelUrl: `${DOMAIN}/tools/ai-readiness-audit?vs=${encodeURIComponent('https://' + host)}`,
    };
  }

  _evaluateCommunityPromotion(entry) {
    if (!entry || entry.isSeed || entry.promoted) return false;
    if (/stripe/i.test(entry.host || '')) return false;
    const acme = this._getAcme();
    if (acme && typeof acme.validatePublicBattleHost === 'function') {
      if (!acme.validatePublicBattleHost(entry.host).ok) return false;
    }
    if (entry.status !== 'scanned' || Number(entry.consecutiveFailures || 0) > 0) return false;
    if (Number(entry.demandHits || 0) < PROMOTION_MIN_DEMAND) return false;

    const promotedList = Array.from(this.entries.values()).filter((e) => e && !e.isSeed && e.promoted);
    if (promotedList.length < MAX_PROMOTED_COMMUNITY) {
      entry.promoted = true;
      entry.promotedAt = new Date().toISOString();
      return true;
    }
    const staleCutoff = Date.now() - (14 * 24 * 60 * 60 * 1000);
    const replaceable = promotedList
      .filter((e) => {
        const lastReq = Date.parse(e.lastRequestedAt || e.promotedAt || '');
        return (!Number.isNaN(lastReq) && lastReq < staleCutoff) && Number(e.demandHits || 0) < Number(entry.demandHits || 0);
      })
      .sort((a, b) => Number(a.demandHits || 0) - Number(b.demandHits || 0));
    if (replaceable.length > 0) {
      replaceable[0].promoted = false;
      entry.promoted = true;
      entry.promotedAt = new Date().toISOString();
      return true;
    }
    return false;
  }

  /**
   * Live ingestion hook called on every scan (user teaser or SAL/1.0 Loop #8 tick).
   * Appends history[] (cap 30, 6h unchanged dedup), emits real Seismograph mover events,
   * and evaluates autonomous community promotion. Idempotent on (host, scannedAt).
   */
  ingestLiveAudit(auditRecord, { countDemand = true } = {}) {
    if (!auditRecord || !auditRecord.host) return { ok: false, error: 'invalid_audit_record' };
    this._syncFromDisk();
    this._syncMoversFromDisk();

    const next = this._toSummaryFromAudit(auditRecord);
    if (!next) return { ok: false, error: 'summary_failed' };

    const prev = this.entries.get(next.host) || null;
    if (prev && prev.scannedAt && next.scannedAt && String(next.scannedAt) <= String(prev.scannedAt)) {
      if (countDemand) {
        prev.demandHits = Number(prev.demandHits || 0) + 1;
        prev.lastRequestedAt = new Date().toISOString();
        this._evaluateCommunityPromotion(prev);
        this._persistToDisk();
      }
      return { ok: true, host: next.host, recorded: false, duplicate: true, mover: null };
    }

    const mover = detectMoverEvent(prev, next);
    const prevHistory = Array.isArray(prev && prev.history) ? prev.history.slice() : [];
    const lastPt = prevHistory.length ? prevHistory[prevHistory.length - 1] : null;
    const elapsedMs = lastPt ? (Date.parse(next.scannedAt) - Date.parse(lastPt.at)) : Infinity;
    const shouldAppendPt = !lastPt || Boolean(mover) || Number.isNaN(elapsedMs) || elapsedMs >= HISTORY_UNCHANGED_INTERVAL_MS;
    if (shouldAppendPt) {
      prevHistory.push(toHistoryPoint(next));
    }
    const history = prevHistory.length > MAX_HISTORY_PER_DOMAIN
      ? prevHistory.slice(prevHistory.length - MAX_HISTORY_PER_DOMAIN)
      : prevHistory;

    const merged = {
      ...next,
      previousScore: (prev && prev.status === 'scanned' && typeof prev.score === 'number')
        ? (mover ? prev.score : (prev.previousScore != null ? prev.previousScore : prev.score))
        : null,
      scoreDelta: mover ? mover.delta : Number((prev && prev.scoreDelta) || 0),
      lastChangedAt: mover ? mover.toScannedAt : ((prev && prev.lastChangedAt) || null),
      scanCount: Number((prev && prev.scanCount) || 0) + 1,
      demandHits: Number((prev && prev.demandHits) || 0) + (countDemand ? 1 : 0),
      lastRequestedAt: countDemand ? new Date().toISOString() : ((prev && prev.lastRequestedAt) || null),
      promoted: Boolean(prev && prev.promoted),
      promotedAt: (prev && prev.promotedAt) || null,
      consecutiveFailures: 0,
      backoffUntil: null,
      history,
    };

    this._evaluateCommunityPromotion(merged);
    this.entries.set(merged.host, merged);
    if (mover) this._appendMover(mover);
    this._persistToDisk();
    return { ok: true, host: merged.host, recorded: true, mover };
  }

  recordDomainInterest(rawHost) {
    const h = String(rawHost || '').trim().toLowerCase();
    if (!h || SEED_MAP.has(h) || /stripe/i.test(h)) return false;
    const now = Date.now();
    const prevHit = this._interestThrottle.get(h) || 0;
    if (now - prevHit < 5 * 60 * 1000) return false;
    this._interestThrottle.set(h, now);
    if (this._interestThrottle.size > 1000) {
      const oldest = this._interestThrottle.keys().next().value;
      if (oldest) this._interestThrottle.delete(oldest);
    }
    this._syncFromDisk();
    const rec = this.entries.get(h);
    if (!rec) return false;
    rec.demandHits = Number(rec.demandHits || 0) + 1;
    rec.lastRequestedAt = new Date().toISOString();
    this._evaluateCommunityPromotion(rec);
    this._persistToDisk();
    return true;
  }

  _collectMergedRecords() {
    this._syncFromDisk();
    const merged = new Map();

    // 1. Initialize all 64 curated seeds as queued (never fabricate scores)
    for (const s of SEED_DOMAINS) {
      merged.set(canonicalHost(s.host), {
        host: s.host,
        label: s.label,
        category: s.category,
        isSeed: true,
        status: 'queued',
        score: null,
        passedCount: null,
        checksTotal: 12,
        gapsCount: null,
        gapIds: [],
        topGap: null,
        hasLlmsTxt: null,
        hasJsonLd: null,
        hasHsts: null,
        hasCsp: null,
        aiBotsBlocked: [],
        previousScore: null,
        scoreDelta: 0,
        lastChangedAt: null,
        scanCount: 0,
        demandHits: 0,
        lastRequestedAt: null,
        promoted: false,
        promotedAt: null,
        consecutiveFailures: 0,
        backoffUntil: null,
        scannedAt: null,
        history: [],
        reportUrl: `${DOMAIN}/audit/${encodeURIComponent(s.host)}`,
        badgeUrl: `${DOMAIN}/api/magnet/badge?domain=${encodeURIComponent(s.host)}`,
        ogCardUrl: `${DOMAIN}/api/og/audit-card.svg?domain=${encodeURIComponent(s.host)}`,
        duelUrl: `${DOMAIN}/tools/ai-readiness-audit?vs=${encodeURIComponent('https://' + s.host)}`,
      });
    }

    // 2. Overlay persisted world-index entries (canonical host key:
    // www/non-www duplicates collapse, the newer scan wins a collision)
    for (const [host, entry] of this.entries.entries()) {
      if (!entry) continue;
      const ch = canonicalHost(host);
      if (entry.status === 'scanned' || SEED_MAP.has(ch)) {
        const seed = SEED_MAP.get(ch);
        const existing = merged.get(ch);
        if (existing && existing.status === 'scanned' && entry.status === 'scanned'
          && String(existing.scannedAt || '') > String(entry.scannedAt || '')) {
          continue;
        }
        merged.set(ch, {
          ...entry,
          host: ch,
          isSeed: Boolean(seed),
          category: seed ? seed.category : (entry.category || 'community'),
          label: seed ? seed.label : (entry.label || host),
          history: Array.isArray(entry.history) ? entry.history : [],
          gapIds: Array.isArray(entry.gapIds) ? entry.gapIds : [],
        });
      }
    }

    // 3. Merge live ACME/1.0 persisted audits (cross-process synced) preferring newer scan
    const acme = this._getAcme();
    if (acme && typeof acme.listPersistedAudits === 'function') {
      const audits = acme.listPersistedAudits({ limit: 500, sort: 'recent' });
      for (const a of audits) {
        const summary = this._toSummaryFromAudit(a);
        if (!summary) continue;
        const prev = merged.get(summary.host);
        if (!prev || prev.status !== 'scanned' || String(summary.scannedAt || '') > String(prev.scannedAt || '')) {
          merged.set(summary.host, {
            ...summary,
            history: (prev && Array.isArray(prev.history) && prev.history.length) ? prev.history : [toHistoryPoint(summary)],
            scoreDelta: (prev && prev.scoreDelta) || 0,
            previousScore: (prev && prev.previousScore != null) ? prev.previousScore : null,
            demandHits: Number((prev && prev.demandHits) || 0),
            promoted: Boolean(prev && prev.promoted),
          });
        }
      }
    }

    // Final integrity pass: no surface (page, API, badge, sitemap, VS)
    // may show a score its own check counts do not prove.
    return Array.from(merged.values()).map((e) => {
      if (!e || e.status !== 'scanned') return e;
      const derived = deriveScore(e.score, e.passedCount, e.checksTotal);
      return derived == null || derived === e.score ? e : { ...e, score: derived };
    });
  }

  getDomainRecord(rawHost) {
    const h = canonicalHost(rawHost);
    if (!h) return null;
    const lb = this.getLeaderboard({ limit: 250 });
    return (lb.entries || []).find((e) => e.host === h) || null;
  }

  /**
   * Autonomous SAL/1.0 Loop #8 tick: scans up to `batchSize` stale/unscanned domains sequentially
   * across curated seeds (24h TTL) and auto-promoted community domains (48h TTL, max 1/tick if seeds wait),
   * respecting backoff circuit breakers and test-mode dry-run safety.
   */
  async runIndexScanTick({ batchSize = 2, dryRunHtmlMap = null, allowNetworkInTest = false } = {}) {
    if (this.inFlight) {
      return { ok: true, skipped: true, reason: 'scan_in_flight' };
    }
    this.inFlight = true;
    this.ticksRun += 1;
    this.lastTickAt = new Date().toISOString();
    const maxBatch = Math.max(1, Math.min(8, Number(batchSize) || 2));

    try {
      const isTestDry = process.env.NODE_ENV === 'test' && !dryRunHtmlMap && !allowNetworkInTest;
      const all = this._collectMergedRecords();
      const now = Date.now();

      const eligibleSeeds = [];
      const eligiblePromoted = [];

      for (const item of all) {
        if (item.backoffUntil && Date.parse(item.backoffUntil) > now) continue;
        if (item.isSeed) {
          if (item.status !== 'scanned' || !item.scannedAt) {
            eligibleSeeds.push(item);
          } else {
            const age = now - Date.parse(item.scannedAt);
            if (Number.isNaN(age) || age >= SEED_RESCAN_TTL_MS) eligibleSeeds.push(item);
          }
        } else if (item.promoted) {
          const age = item.scannedAt ? (now - Date.parse(item.scannedAt)) : Infinity;
          if (Number.isNaN(age) || age >= COMMUNITY_RESCAN_TTL_MS) eligiblePromoted.push(item);
        }
      }

      eligibleSeeds.sort((a, b) => {
        if (a.host === 'zeusai.pro' && a.status !== 'scanned') return -1;
        if (b.host === 'zeusai.pro' && b.status !== 'scanned') return 1;
        if (a.status !== 'scanned' && b.status === 'scanned') return -1;
        if (a.status === 'scanned' && b.status !== 'scanned') return 1;
        return String(a.scannedAt || '').localeCompare(String(b.scannedAt || ''));
      });
      eligiblePromoted.sort((a, b) => String(a.scannedAt || '').localeCompare(String(b.scannedAt || '')));

      const batch = [];
      // Reserve at most 1 slot for promoted community when seeds are queued
      if (eligibleSeeds.length === 0) {
        batch.push(...eligiblePromoted.slice(0, maxBatch));
      } else {
        const promoQuota = (maxBatch >= 2 && eligiblePromoted.length > 0 && eligibleSeeds.every((s) => s.status === 'scanned')) ? 1 : 0;
        batch.push(...eligibleSeeds.slice(0, maxBatch - promoQuota));
        if (promoQuota > 0) batch.push(...eligiblePromoted.slice(0, promoQuota));
      }

      if (isTestDry) {
        this.lastTickResult = {
          ok: true,
          protocol: PROTOCOL,
          dryRun: true,
          queuedCandidates: eligibleSeeds.length + eligiblePromoted.length,
          selectedBatch: batch.map((b) => b.host),
        };
        return this.lastTickResult;
      }

      const acme = this._getAcme();
      if (!acme || typeof acme.runProofBeforePayTeaser !== 'function') {
        return { ok: false, error: 'acme_unavailable' };
      }

      const scanned = [];
      const failed = [];
      const moversDetected = [];
      for (let idx = 0; idx < batch.length; idx += 1) {
        const item = batch[idx];
        const dryHtml = dryRunHtmlMap && typeof dryRunHtmlMap[item.host] === 'string'
          ? dryRunHtmlMap[item.host]
          : null;
        if (idx > 0 && dryHtml === null && process.env.NODE_ENV !== 'test') {
          await sleepMs(400);
        }
        try {
          const res = await acme.runProofBeforePayTeaser(`https://${item.host}`, {
            dryRunHtml: dryHtml,
            fromIndexTick: true,
          });
          if (res && res.ok) {
            const ingestRes = this.ingestLiveAudit({
              host: res.host || item.host,
              url: res.url || `https://${item.host}`,
              title: item.label,
              score: res.liveScore,
              passedCount: res.checksPassed,
              checksTotal: res.checksTotal,
              detectedGaps: res.detectedGaps,
              aiBotsBlocked: res.aiBotsBlocked,
              scannedAt: res.scannedAt,
            }, { countDemand: false });
            scanned.push({ host: res.host || item.host, score: res.liveScore, checksPassed: res.checksPassed });
            if (ingestRes && ingestRes.mover) moversDetected.push(ingestRes.mover);
          } else {
            this._recordScanFailure(item.host);
            failed.push({ host: item.host, error: (res && res.error) || 'scan_failed' });
          }
        } catch (err) {
          this._recordScanFailure(item.host);
          failed.push({ host: item.host, error: String((err && err.message) || err).slice(0, 80) });
        }
      }

      this._compactMoversIfOversized();
      this.lastTickResult = {
        ok: true,
        protocol: PROTOCOL,
        at: this.lastTickAt,
        scannedCount: scanned.length,
        failedCount: failed.length,
        moversDetectedCount: moversDetected.length,
        scanned,
        failed,
      };
      return this.lastTickResult;
    } finally {
      this.inFlight = false;
    }
  }

  _recordScanFailure(host) {
    const h = String(host || '').toLowerCase();
    const cur = this.entries.get(h);
    if (!cur) return;
    const fails = Number(cur.consecutiveFailures || 0) + 1;
    cur.consecutiveFailures = fails;
    const delay = BACKOFF_SCHEDULE_MS[Math.min(fails - 1, BACKOFF_SCHEDULE_MS.length - 1)];
    cur.backoffUntil = new Date(Date.now() + delay).toISOString();
    if (!cur.isSeed && fails >= 3) {
      cur.promoted = false;
    }
    this._persistToDisk();
  }

  getLeaderboard({ category = 'all', query = '', limit = 100, scannedOnly = false } = {}) {
    const all = this._collectMergedRecords();
    const scannedAll = all
      .filter((x) => x.status === 'scanned' && typeof x.score === 'number')
      .sort((a, b) => (b.score - a.score)
        || (b.passedCount - a.passedCount)
        || String(b.scannedAt || '').localeCompare(String(a.scannedAt || '')));

    const rankByHost = new Map();
    scannedAll.forEach((item, idx) => {
      rankByHost.set(item.host, idx + 1);
    });

    const cat = String(category || 'all').trim().toLowerCase();
    const q = String(query || '').trim().toLowerCase();

    let filtered = all.map((item) => ({
      ...item,
      rank: rankByHost.has(item.host) ? rankByHost.get(item.host) : null,
    }));

    if (scannedOnly) {
      filtered = filtered.filter((x) => x.status === 'scanned');
    }
    if (cat && cat !== 'all') {
      filtered = filtered.filter((x) => x.category === cat);
    }
    if (q) {
      filtered = filtered.filter((x) => x.host.includes(q)
        || String(x.label || '').toLowerCase().includes(q)
        || String(x.category || '').toLowerCase().includes(q));
    }

    filtered.sort((a, b) => {
      if (a.rank != null && b.rank != null) return a.rank - b.rank;
      if (a.rank != null) return -1;
      if (b.rank != null) return 1;
      return a.host.localeCompare(b.host);
    });

    const cap = Math.max(1, Math.min(1000, Number(limit) || 100));
    const avgScore = scannedAll.length > 0
      ? Math.round((scannedAll.reduce((acc, x) => acc + Number(x.score || 0), 0) / scannedAll.length) * 10) / 10
      : null;

    const categoryBreakdown = {};
    for (const item of all) {
      const k = item.category || 'community';
      if (!categoryBreakdown[k]) categoryBreakdown[k] = { total: 0, scanned: 0 };
      categoryBreakdown[k].total += 1;
      if (item.status === 'scanned') categoryBreakdown[k].scanned += 1;
    }

    return {
      ok: true,
      protocol: PROTOCOL,
      generatedAt: new Date().toISOString(),
      indexUrl: `${DOMAIN}/index/ai-readiness`,
      apiUrl: `${DOMAIN}/api/aiwi/index`,
      moversApiUrl: `${DOMAIN}/api/aiwi/movers`,
      rssFeedUrl: `${DOMAIN}/feed/ai-readiness.xml`,
      stats: {
        totalTracked: all.length,
        seedDomainsCount: SEED_DOMAINS.length,
        promotedCommunityCount: all.filter((x) => !x.isSeed && x.promoted).length,
        scannedCount: scannedAll.length,
        queuedCount: all.length - scannedAll.length,
        avgScore,
        passingLlmsTxtCount: scannedAll.filter((x) => x.hasLlmsTxt).length,
        blockingAiBotsCount: scannedAll.filter((x) => Array.isArray(x.aiBotsBlocked) && x.aiBotsBlocked.length > 0).length,
        categoryBreakdown,
      },
      categories: ['all', 'ai', 'devtools', 'saas', 'commerce', 'enterprise', 'crypto', 'media', 'community'],
      entries: filtered.slice(0, cap),
      honesty: 'Every score in this world index is produced by a live 12-point HTTP + /llms.txt + /robots.txt + Schema + Security scan; queued domains display no synthetic score until scanned.',
    };
  }

  getMovers({ limit = 50, direction = 'all', category = 'all', host = '', since = '' } = {}) {
    this._syncMoversFromDisk();
    this._syncFromDisk();
    const dir = String(direction || 'all').trim().toLowerCase();
    const cat = String(category || 'all').trim().toLowerCase();
    const hq = String(host || '').trim().toLowerCase();
    const sinceMs = since ? Date.parse(since) : NaN;
    const cutoff24h = Date.now() - (24 * 60 * 60 * 1000);

    let list = this.movers.slice();
    if (dir && dir !== 'all') {
      if (dir === 'up') list = list.filter((m) => m.direction === 'improvement' || Number(m.delta) > 0);
      else if (dir === 'down' || dir === 'regressions') list = list.filter((m) => m.direction === 'regression' || Number(m.delta) < 0);
      else list = list.filter((m) => m.direction === dir);
    }
    if (cat && cat !== 'all') {
      list = list.filter((m) => String(m.category || '').toLowerCase() === cat);
    }
    if (hq) {
      list = list.filter((m) => String(m.host || '').toLowerCase().includes(hq));
    }
    if (!Number.isNaN(sinceMs)) {
      list = list.filter((m) => Date.parse(m.toScannedAt || '') >= sinceMs);
    }

    const recent24h = this.movers.filter((m) => {
      const ts = Date.parse(m.toScannedAt || '');
      return !Number.isNaN(ts) && ts >= cutoff24h;
    });

    const domainsWithHistory = Array.from(this.entries.values())
      .filter((e) => e && Array.isArray(e.history) && e.history.length >= 1).length;
    const cap = Math.max(1, Math.min(200, Number(limit) || 50));

    return {
      ok: true,
      protocol: `${PROTOCOL}-SEISMOGRAPH`,
      generatedAt: new Date().toISOString(),
      feedUrl: `${DOMAIN}/feed/ai-readiness.xml`,
      indexUrl: `${DOMAIN}/index/ai-readiness`,
      summary: {
        totalEvents: this.movers.length,
        regressions24h: recent24h.filter((m) => m.direction === 'regression').length,
        improvements24h: recent24h.filter((m) => m.direction === 'improvement').length,
        newlyBrokenLlmsTxt24h: recent24h.filter((m) => Array.isArray(m.signals) && m.signals.includes('llms_txt_broken')).length,
        newlyBlockedAiBots24h: recent24h.filter((m) => Array.isArray(m.signals) && m.signals.includes('ai_bots_newly_blocked')).length,
        domainsWithHistory,
      },
      movers: list.slice(0, cap),
      honesty: 'Only measured deltas between consecutive live 12-point scans are emitted; first-time scans produce no synthetic mover events.',
    };
  }

  getSeismographMovers(opts) {
    return this.getMovers(opts);
  }

  renderMoversRssXml({ limit = 50 } = {}) {
    const snap = this.getMovers({ limit });
    const nowRfc = new Date().toUTCString();
    let itemsXml = '';

    if (snap.movers.length > 0) {
      itemsXml = snap.movers.map((m) => {
        const pub = m.toScannedAt ? new Date(m.toScannedAt).toUTCString() : nowRfc;
        const desc = `${m.headline}. Compare head-to-head: ${m.vsZeusUrl} · Full 12-point report: ${m.reportUrl}`;
        return `    <item>
      <title>${escXml(m.headline)}</title>
      <link>${escXml(m.reportUrl)}</link>
      <guid isPermaLink="false">${escXml(m.id)}</guid>
      <pubDate>${escXml(pub)}</pubDate>
      <category>${escXml(m.direction)}</category>
      <category>${escXml(m.category || 'community')}</category>
      <description>${escXml(desc)}</description>
    </item>`;
      }).join('\n');
    } else {
      // Cold-start honest live benchmark items (zero fabricated deltas)
      const lb = this.getLeaderboard({ scannedOnly: true, limit: 10 });
      if (lb.entries.length > 0) {
        itemsXml = lb.entries.map((e) => {
          const pub = e.scannedAt ? new Date(e.scannedAt).toUTCString() : nowRfc;
          const title = `[Live Benchmark] ${e.host}: ${e.score}/100 (${e.passedCount}/${e.checksTotal} checks)`;
          const vsUrl = e.host === 'zeusai.pro' ? `${DOMAIN}/index/ai-readiness` : `${DOMAIN}/vs/zeusai.pro-vs-${encodeURIComponent(e.host)}`;
          const desc = `Verified live 12-point AI-Search & Security score for ${e.host}: ${e.score}/100. Report: ${e.reportUrl} · Head-to-head battle: ${vsUrl}`;
          return `    <item>
      <title>${escXml(title)}</title>
      <link>${escXml(e.reportUrl)}</link>
      <guid isPermaLink="false">${escXml('bench_' + e.host + '_' + (e.scannedAt || 'init'))}</guid>
      <pubDate>${escXml(pub)}</pubDate>
      <category>benchmark</category>
      <category>${escXml(e.category || 'community')}</category>
      <description>${escXml(desc)}</description>
    </item>`;
        }).join('\n');
      } else {
        itemsXml = `    <item>
      <title>ZeusAI AI-Readiness Seismograph Active — Monitoring ${SEED_DOMAINS.length} Global Domains</title>
      <link>${escXml(DOMAIN)}/index/ai-readiness</link>
      <guid isPermaLink="false">aiwi-seismograph-armed</guid>
      <pubDate>${escXml(nowRfc)}</pubDate>
      <category>status</category>
      <description>Live 12-point AI-Search &amp; Security monitoring is active across ${SEED_DOMAINS.length} curated global domains. Real score deltas appear automatically.</description>
    </item>`;
      }
    }

    return `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">
  <channel>
    <title>ZeusAI AI-Readiness Seismograph — Live Movers &amp; Regressions</title>
    <link>${escXml(DOMAIN)}/index/ai-readiness</link>
    <atom:link href="${escXml(DOMAIN)}/feed/ai-readiness.xml" rel="self" type="application/rss+xml"/>
    <description>Real-time 12-point AI-Search (/llms.txt, AI bots, Schema JSON-LD, HSTS/CSP) score movements and regressions across global websites. Zero fabricated metrics.</description>
    <language>en</language>
    <lastBuildDate>${escXml(nowRfc)}</lastBuildDate>
    <ttl>30</ttl>
${itemsXml}
  </channel>
</rss>`;
  }

  buildMoversJsonFeedItems({ limit = 15 } = {}) {
    const snap = this.getMovers({ limit });
    return snap.movers.map((m) => ({
      id: `${DOMAIN}/audit/${encodeURIComponent(m.host)}#${m.id}`,
      url: m.reportUrl,
      title: `📡 AI-Readiness Seismograph: ${m.headline}`,
      content_text: `${m.headline}. Head-to-head battle: ${m.vsZeusUrl}`,
      date_published: m.toScannedAt,
      tags: ['aiwi-seismograph', m.direction, m.category || 'community'],
    }));
  }

  getFeaturedBattlePairs({ limit = 24 } = {}) {
    const lb = this.getLeaderboard({ limit: 250 });
    const byHost = new Map((lb.entries || []).map((e) => [e.host, e]));
    const seen = new Set();
    const out = [];

    const addPair = (a, b, source) => {
      if (!a || !b || a === b || /stripe/i.test(a) || /stripe/i.test(b)) return;
      const key = `${a}-vs-${b}`;
      if (seen.has(key)) return;
      seen.add(key);
      const rA = byHost.get(a) || null;
      const rB = byHost.get(b) || null;
      out.push({
        pair: key,
        hostA: a,
        hostB: b,
        scoreA: rA && rA.status === 'scanned' ? rA.score : null,
        scoreB: rB && rB.status === 'scanned' ? rB.score : null,
        bothScanned: Boolean(rA && rA.status === 'scanned' && rB && rB.status === 'scanned'),
        source,
        url: `${DOMAIN}/vs/${encodeURIComponent(key)}`,
        ogCardUrl: `${DOMAIN}/api/og/duel-card.svg?a=${encodeURIComponent(a)}&b=${encodeURIComponent(b)}`,
      });
    };

    for (const [a, b] of CURATED_BATTLE_PAIRS) addPair(a, b, 'curated');
    // Dynamic: top regressions vs zeusai.pro
    const mv = this.getMovers({ limit: 8, direction: 'regression' });
    for (const m of (mv.movers || [])) {
      if (m.host && m.host !== 'zeusai.pro') addPair('zeusai.pro', m.host, 'seismograph_mover');
    }
    return out.slice(0, Math.max(1, Math.min(48, Number(limit) || 24)));
  }

  getStatus() {
    const lb = this.getLeaderboard({ limit: 5 });
    const mv = this.getMovers({ limit: 5 });
    return {
      ok: true,
      protocol: PROTOCOL,
      startedAt: this.startedAt,
      ticksRun: this.ticksRun,
      lastTickAt: this.lastTickAt,
      inFlight: this.inFlight,
      stats: lb.stats,
      seismograph: mv.summary,
      indexUrl: `${DOMAIN}/index/ai-readiness`,
      apiUrl: `${DOMAIN}/api/aiwi/index`,
      moversApiUrl: `${DOMAIN}/api/aiwi/movers`,
      rssFeedUrl: `${DOMAIN}/feed/ai-readiness.xml`,
    };
  }

  health() {
    return this.getStatus();
  }
}

const instance = new AiReadinessWorldIndex();
module.exports = instance;
module.exports.SEED_DOMAINS = SEED_DOMAINS;
module.exports.CURATED_BATTLE_PAIRS = CURATED_BATTLE_PAIRS;
module.exports.PROTOCOL = PROTOCOL;
