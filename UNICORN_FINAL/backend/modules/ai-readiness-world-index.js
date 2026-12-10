// =====================================================================
// OWNERSHIP: Acest fișier este proprietatea exclusivă a lui Vladoi Ionut
// Email: vladoi_ionut@yahoo.com
// BTC Address: bc1q4f7e66z87mdfj56kz0dj5hvcnpmh0qh4wuv22e
// Protocol: AIWI/1.0 — Autonomous Global AI-Readiness World Index
// Orice copiere, modificare sau distribuție neautorizată este interzisă.
// =====================================================================

'use strict';

const fs = require('fs');
const path = require('path');

const PROTOCOL = 'AIWI/1.0';
const APP_ROOT = path.resolve(__dirname, '..', '..');
const DOMAIN = (process.env.PUBLIC_APP_URL || 'https://zeusai.pro')
  .replace(/^['"]|['"]$/g, '')
  .replace(/\/+$/, '');
const RESCAN_TTL_MS = 24 * 60 * 60 * 1000;

// 32 curated public domains across 6 global industries (zero synthetic scores — every score is live-scanned)
const SEED_DOMAINS = [
  // AI & Frontier Labs
  { host: 'zeusai.pro', label: 'ZeusAI', category: 'ai' },
  { host: 'openai.com', label: 'OpenAI', category: 'ai' },
  { host: 'anthropic.com', label: 'Anthropic', category: 'ai' },
  { host: 'perplexity.ai', label: 'Perplexity', category: 'ai' },
  { host: 'huggingface.co', label: 'Hugging Face', category: 'ai' },
  { host: 'mistral.ai', label: 'Mistral AI', category: 'ai' },
  // DevTools & Cloud Infrastructure
  { host: 'github.com', label: 'GitHub', category: 'devtools' },
  { host: 'vercel.com', label: 'Vercel', category: 'devtools' },
  { host: 'cloudflare.com', label: 'Cloudflare', category: 'devtools' },
  { host: 'supabase.com', label: 'Supabase', category: 'devtools' },
  { host: 'linear.app', label: 'Linear', category: 'devtools' },
  { host: 'netlify.com', label: 'Netlify', category: 'devtools' },
  // Global SaaS & Productivity
  { host: 'notion.so', label: 'Notion', category: 'saas' },
  { host: 'figma.com', label: 'Figma', category: 'saas' },
  { host: 'slack.com', label: 'Slack', category: 'saas' },
  { host: 'hubspot.com', label: 'HubSpot', category: 'saas' },
  { host: 'atlassian.com', label: 'Atlassian', category: 'saas' },
  { host: 'zoom.us', label: 'Zoom', category: 'saas' },
  // Commerce & Digital Marketplaces
  { host: 'shopify.com', label: 'Shopify', category: 'commerce' },
  { host: 'paypal.com', label: 'PayPal', category: 'commerce' },
  { host: 'gumroad.com', label: 'Gumroad', category: 'commerce' },
  { host: 'etsy.com', label: 'Etsy', category: 'commerce' },
  { host: 'ebay.com', label: 'eBay', category: 'commerce' },
  // Enterprise Cloud & Data
  { host: 'salesforce.com', label: 'Salesforce', category: 'enterprise' },
  { host: 'datadoghq.com', label: 'Datadog', category: 'enterprise' },
  { host: 'snowflake.com', label: 'Snowflake', category: 'enterprise' },
  { host: 'mongodb.com', label: 'MongoDB', category: 'enterprise' },
  { host: 'twilio.com', label: 'Twilio', category: 'enterprise' },
  // Tech Media & Builder Hubs
  { host: 'ycombinator.com', label: 'Y Combinator', category: 'media' },
  { host: 'techcrunch.com', label: 'TechCrunch', category: 'media' },
  { host: 'wired.com', label: 'WIRED', category: 'media' },
  { host: 'stackoverflow.com', label: 'Stack Overflow', category: 'media' },
];

const SEED_MAP = new Map(SEED_DOMAINS.map((d) => [d.host, d]));

function resolveDataDir() {
  const dir = process.env.AIWI_DATA_DIR
    || process.env.ACME_DATA_DIR
    || (process.env.ZEUS_STATE_DIR ? path.join(process.env.ZEUS_STATE_DIR, 'client-magnet') : null)
    || path.join(APP_ROOT, 'data', 'client-magnet');
  try { fs.mkdirSync(dir, { recursive: true }); } catch (_) {}
  return dir;
}

class AiReadinessWorldIndex {
  constructor() {
    this.protocol = PROTOCOL;
    this.startedAt = new Date().toISOString();
    this.entries = new Map(); // host -> persisted summary
    this._lastSig = '';
    this.inFlight = false;
    this.ticksRun = 0;
    this.lastTickAt = null;
    this.lastTickResult = null;
    this._syncFromDisk();
  }

  _indexPath() {
    return path.join(resolveDataDir(), 'world-index.json');
  }

  _syncFromDisk() {
    try {
      const p = this._indexPath();
      if (!fs.existsSync(p)) return;
      const st = fs.statSync(p);
      const sig = `${p}:${st.mtimeMs}:${st.size}`;
      if (sig === this._lastSig) return;
      this._lastSig = sig;
      const raw = JSON.parse(fs.readFileSync(p, 'utf8'));
      const list = Array.isArray(raw && raw.entries) ? raw.entries : [];
      for (const item of list) {
        if (item && item.host) {
          this.entries.set(String(item.host).toLowerCase(), item);
        }
      }
    } catch (_) {}
  }

  _persistToDisk() {
    try {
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
    const host = String(audit.host).toLowerCase();
    const seed = SEED_MAP.get(host);
    const gaps = Array.isArray(audit.detectedGaps) ? audit.detectedGaps : [];
    const gapIds = new Set(gaps.map((g) => String(g.id || '').toLowerCase()));
    const hasLlmsTxt = !gapIds.has('llms_txt_present');
    const hasJsonLd = !gapIds.has('structured_jsonld');
    const hasHsts = !gapIds.has('security_hsts');
    const hasCsp = !gapIds.has('security_csp');
    const aiBotsBlocked = Array.isArray(audit.aiBotsBlocked) ? audit.aiBotsBlocked : [];
    return {
      host,
      label: seed ? seed.label : (audit.title ? String(audit.title).slice(0, 48) : host),
      category: seed ? seed.category : 'community',
      isSeed: Boolean(seed),
      status: 'scanned',
      score: Number(audit.score || 0),
      passedCount: Number(audit.passedCount || 0),
      checksTotal: Number(audit.checksTotal || 12),
      gapsCount: gaps.length,
      topGap: gaps[0] ? String(gaps[0].issue || gaps[0].id) : null,
      hasLlmsTxt,
      hasJsonLd,
      hasHsts,
      hasCsp,
      aiBotsBlocked,
      scannedAt: audit.scannedAt || new Date().toISOString(),
      reportUrl: `${DOMAIN}/audit/${encodeURIComponent(host)}`,
      badgeUrl: `${DOMAIN}/api/magnet/badge?domain=${encodeURIComponent(host)}`,
      ogCardUrl: `${DOMAIN}/api/og/audit-card.svg?domain=${encodeURIComponent(host)}`,
      duelUrl: `${DOMAIN}/tools/ai-readiness-audit?vs=${encodeURIComponent('https://' + host)}`,
    };
  }

  _collectMergedRecords() {
    this._syncFromDisk();
    const merged = new Map();

    // 1. Initialize all 32 curated seeds as queued (never fabricate a score before scanning)
    for (const s of SEED_DOMAINS) {
      merged.set(s.host, {
        host: s.host,
        label: s.label,
        category: s.category,
        isSeed: true,
        status: 'queued',
        score: null,
        passedCount: null,
        checksTotal: 12,
        gapsCount: null,
        topGap: null,
        hasLlmsTxt: null,
        hasJsonLd: null,
        hasHsts: null,
        hasCsp: null,
        aiBotsBlocked: [],
        scannedAt: null,
        reportUrl: `${DOMAIN}/audit/${encodeURIComponent(s.host)}`,
        badgeUrl: `${DOMAIN}/api/magnet/badge?domain=${encodeURIComponent(s.host)}`,
        ogCardUrl: `${DOMAIN}/api/og/audit-card.svg?domain=${encodeURIComponent(s.host)}`,
        duelUrl: `${DOMAIN}/tools/ai-readiness-audit?vs=${encodeURIComponent('https://' + s.host)}`,
      });
    }

    // 2. Overlay persisted world-index entries
    for (const [host, entry] of this.entries.entries()) {
      if (entry && entry.status === 'scanned') {
        merged.set(host, entry);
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
        if (!prev || prev.status !== 'scanned' || String(summary.scannedAt || '') >= String(prev.scannedAt || '')) {
          merged.set(summary.host, summary);
        }
      }
    }

    return Array.from(merged.values());
  }

  /**
   * Autonomous SAL/1.0 Loop #8 tick: scans up to `batchSize` stale/unscanned seed domains sequentially.
   * Respects in-flight mutex and never makes external HTTP requests in NODE_ENV==='test' unless dryRunHtmlMap or allowNetworkInTest is passed.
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

      // Prioritize unscanned seeds (with zeusai.pro first), then oldest scanned > 24h
      const candidates = all.filter((item) => {
        if (!item.isSeed) return false;
        if (item.status !== 'scanned' || !item.scannedAt) return true;
        const age = now - Date.parse(item.scannedAt);
        return Number.isNaN(age) || age >= RESCAN_TTL_MS;
      });
      candidates.sort((a, b) => {
        if (a.host === 'zeusai.pro' && a.status !== 'scanned') return -1;
        if (b.host === 'zeusai.pro' && b.status !== 'scanned') return 1;
        if (a.status !== 'scanned' && b.status === 'scanned') return -1;
        if (a.status === 'scanned' && b.status !== 'scanned') return 1;
        return String(a.scannedAt || '').localeCompare(String(b.scannedAt || ''));
      });

      const batch = candidates.slice(0, maxBatch);
      if (isTestDry) {
        this.lastTickResult = {
          ok: true,
          protocol: PROTOCOL,
          dryRun: true,
          queuedCandidates: candidates.length,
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
      for (const item of batch) {
        const dryHtml = dryRunHtmlMap && typeof dryRunHtmlMap[item.host] === 'string'
          ? dryRunHtmlMap[item.host]
          : null;
        try {
          const res = await acme.runProofBeforePayTeaser(`https://${item.host}`, { dryRunHtml: dryHtml });
          if (res && res.ok) {
            const summary = this._toSummaryFromAudit({
              host: res.host || item.host,
              title: item.label,
              score: res.liveScore,
              passedCount: res.checksPassed,
              checksTotal: res.checksTotal,
              detectedGaps: res.detectedGaps,
              aiBotsBlocked: res.aiBotsBlocked,
              scannedAt: res.scannedAt,
            });
            if (summary) {
              this.entries.set(summary.host, summary);
              scanned.push({ host: summary.host, score: summary.score, checksPassed: summary.passedCount });
            }
          } else {
            failed.push({ host: item.host, error: (res && res.error) || 'scan_failed' });
          }
        } catch (err) {
          failed.push({ host: item.host, error: String((err && err.message) || err).slice(0, 80) });
        }
      }

      if (scanned.length > 0) {
        this._persistToDisk();
      }

      this.lastTickResult = {
        ok: true,
        protocol: PROTOCOL,
        at: this.lastTickAt,
        scannedCount: scanned.length,
        failedCount: failed.length,
        scanned,
        failed,
      };
      return this.lastTickResult;
    } finally {
      this.inFlight = false;
    }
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

    const cap = Math.max(1, Math.min(250, Number(limit) || 100));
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
      stats: {
        totalTracked: all.length,
        seedDomainsCount: SEED_DOMAINS.length,
        scannedCount: scannedAll.length,
        queuedCount: all.length - scannedAll.length,
        avgScore,
        passingLlmsTxtCount: scannedAll.filter((x) => x.hasLlmsTxt).length,
        blockingAiBotsCount: scannedAll.filter((x) => Array.isArray(x.aiBotsBlocked) && x.aiBotsBlocked.length > 0).length,
        categoryBreakdown,
      },
      categories: ['all', 'ai', 'devtools', 'saas', 'commerce', 'enterprise', 'media', 'community'],
      entries: filtered.slice(0, cap),
      honesty: 'Every score in this world index is produced by a live 12-point HTTP + /llms.txt + /robots.txt + Schema + Security scan; queued domains display no synthetic score until scanned.',
    };
  }

  getStatus() {
    const lb = this.getLeaderboard({ limit: 5 });
    return {
      ok: true,
      protocol: PROTOCOL,
      startedAt: this.startedAt,
      ticksRun: this.ticksRun,
      lastTickAt: this.lastTickAt,
      inFlight: this.inFlight,
      stats: lb.stats,
      indexUrl: `${DOMAIN}/index/ai-readiness`,
      apiUrl: `${DOMAIN}/api/aiwi/index`,
    };
  }

  health() {
    return this.getStatus();
  }
}

const instance = new AiReadinessWorldIndex();
module.exports = instance;
module.exports.SEED_DOMAINS = SEED_DOMAINS;
module.exports.PROTOCOL = PROTOCOL;
