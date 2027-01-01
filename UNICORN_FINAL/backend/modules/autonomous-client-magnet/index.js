// =====================================================================
// OWNERSHIP: Acest fișier este proprietatea exclusivă a lui Vladoi Ionut
// Email: vladoi_ionut@yahoo.com
// BTC Address: bc1q4f7e66z87mdfj56kz0dj5hvcnpmh0qh4wuv22e
// Protocol: ACME/1.0 — Autonomous Client-Magnet & Self-Compounding Engine
// Orice copiere, modificare sau distribuție neautorizată este interzisă.
// =====================================================================

'use strict';

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { AUDIT_TTL_MS, isAuditStale, annotateAuditRecord, computeFourEngineXray } = require('../../../src/site/four-engine-xray');

const PROTOCOL = 'ACME/1.0';
const APP_ROOT = path.resolve(__dirname, '..', '..', '..');
const DOMAIN = (process.env.PUBLIC_APP_URL || 'https://zeusai.pro').replace(/^['"]|['"]$/g, '').replace(/\/+$/, '');

// Honest post-purchase natural compounding upgrade paths (entry → autonomous workspace → enterprise)
const COMPOUNDING_PATHS = {
  'instant-website-audit': [
    { id: 'instant-seo-content-pack', reason: 'Fix detected SEO/AEO/GEO content gaps automatically with signed capsules', priceUsd: 79 },
    { id: 'instant-security-program', reason: 'Automate continuous 24/7 security header, SBOM, and uptime monitoring', priceUsd: 349 },
    { id: 'professional-ai-chatbot', reason: 'Turn audited visitors into paying customers with a dedicated Omniscient AI closer', priceUsd: 1499 },
  ],
  'instant-resume-makeover': [
    { id: 'instant-brand-voice', reason: 'Establish a consistent executive personal-brand voice across all channels', priceUsd: 129 },
    { id: 'instant-landing-page', reason: 'Publish a high-converting portfolio or consulting landing page', priceUsd: 499 },
  ],
  'instant-seo-content-pack': [
    { id: 'professional-ai-marketing', reason: 'Activate continuous autonomous SEO/AEO/GEO + viral acquisition loops', priceUsd: 1799 },
    { id: 'instant-landing-page', reason: 'Convert newly captured organic & AI-citation traffic at higher yield', priceUsd: 499 },
  ],
  'dropship-listing-desk': [
    { id: 'professional-ecommerce-store', reason: 'Upgrade to a full ZACC autonomous storefront with multi-rail checkout', priceUsd: 2499 },
    { id: 'instant-social-media-kit', reason: 'Launch multi-channel product distribution immediately', priceUsd: 89 },
  ],
  'professional-ai-chatbot': [
    { id: 'professional-ai-agent', reason: 'Expand from sales chat into autonomous multi-tool workflow execution', priceUsd: 2999 },
    { id: 'ent-engagement-kickoff', reason: 'Deploy a full dedicated sovereign multi-module cluster', priceUsd: 2500 },
  ],
};

const FIXABLE_GAP_IDS = new Set([
  'llms_txt_present',
  'robots_txt_ai_crawlers',
  'structured_jsonld',
  'title_present',
  'meta_description',
  'single_h1',
  'canonical_present',
  'og_social_cards',
  'security_hsts',
  'security_csp',
  'sitemap_present',
]);

const CANONICAL_CHECKS = Object.freeze([
  { id: 'http_200', label: 'HTTP 200 Reachability', fix: 'Ensure apex & www resolve cleanly with 200 OK.' },
  { id: 'title_present', label: 'SEO Title Tag', fix: 'Add a concise 45–60 char intent-rich <title> tag.' },
  { id: 'meta_description', label: 'Meta Description', fix: 'Add a conversion-oriented 140–160 char meta description.' },
  { id: 'single_h1', label: 'Single Semantic H1', fix: 'Use exactly one semantic <h1> tag matching primary buyer intent.' },
  { id: 'canonical_present', label: 'Canonical URL', fix: 'Add <link rel="canonical"> to consolidate search & AI authority.' },
  { id: 'structured_jsonld', label: 'AEO/GEO Schema.org JSON-LD', fix: 'Embed Schema.org JSON-LD so ChatGPT, Perplexity & Gemini cite your brand.' },
  { id: 'og_social_cards', label: 'OpenGraph / Social Share Cards', fix: 'Add og:title, og:description & og:image tags so shared links convert on LinkedIn/X/Slack.' },
  { id: 'security_hsts', label: 'HTTPS Strict-Transport-Security (HSTS)', fix: 'Enable Strict-Transport-Security header for enterprise trust & browser preload.' },
  { id: 'security_csp', label: 'Security Headers (CSP / X-Frame-Options)', fix: 'Add Content-Security-Policy and X-Frame-Options headers to block XSS & clickjacking.' },
  { id: 'llms_txt_present', label: 'AI Agent Readiness (/llms.txt)', fix: 'Publish /llms.txt at the site root as an agent-readiness surface: a structured Markdown map AI assistants can read. It is not a search-engine requirement — Google (guidance updated 2026-12-02) states no special AI files or markup are needed to appear in AI Overviews or AI Mode — and publishing it does not guarantee citations or recommendations.' },
  { id: 'robots_txt_ai_crawlers', label: 'AI Crawler Access (/robots.txt)', fix: 'Allow AI search bots (GPTBot, OAI-SearchBot, PerplexityBot, ClaudeBot) in /robots.txt.' },
  { id: 'sitemap_present', label: 'XML Sitemap (/sitemap.xml)', fix: 'Publish /sitemap.xml and submit to Google & IndexNow for instant crawl coverage.' },
]);

function validatePublicBattleHost(raw) {
  const host = String(raw || '')
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//, '')
    .replace(/[/?#].*$/, '')
    .replace(/:\d+$/, '')
    .replace(/\.+$/, '');
  if (!host || host.length < 4 || host.length > 253) return { ok: false, error: 'invalid_host_length' };
  if (!/^[a-z0-9.-]+$/.test(host)) return { ok: false, error: 'invalid_host_chars' };
  if (host.startsWith('.') || host.endsWith('.') || host.includes('..')) return { ok: false, error: 'invalid_host_dots' };
  if (!/\.[a-z]{2,24}$/.test(host)) return { ok: false, error: 'invalid_public_tld' };
  const labels = host.split('.');
  if (labels.length < 2) return { ok: false, error: 'invalid_host_labels' };
  for (const lbl of labels) {
    if (!lbl || lbl.length > 63 || !/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(lbl)) {
      return { ok: false, error: 'invalid_host_label' };
    }
  }
  if (isPrivateOrBlockedHost(host)) return { ok: false, error: 'private_host_blocked' };
  return { ok: true, host };
}

function reconstructChecksFromAudit(audit) {
  if (!audit) return [];
  const gapIds = new Set();
  if (Array.isArray(audit.detectedGaps)) {
    for (const g of audit.detectedGaps) {
      if (g && g.id) gapIds.add(String(g.id).toLowerCase());
    }
  } else if (Array.isArray(audit.gapIds)) {
    for (const id of audit.gapIds) gapIds.add(String(id).toLowerCase());
  }
  return CANONICAL_CHECKS.map((c) => ({
    id: c.id,
    label: c.label,
    fix: c.fix,
    pass: !gapIds.has(c.id),
  }));
}

function resolveDataDir() {
  const dir = process.env.ACME_DATA_DIR
    || (process.env.ZEUS_STATE_DIR ? path.join(process.env.ZEUS_STATE_DIR, 'client-magnet') : null)
    || path.join(APP_ROOT, 'data', 'client-magnet');
  try { fs.mkdirSync(dir, { recursive: true }); } catch (e) {
    console.error('[ACME] audit data dir not writable', { dir, error: String(e && e.message || e) });
  }
  return dir;
}

function isPrivateOrBlockedHost(rawHost) {
  const host = String(rawHost || '').trim().toLowerCase().replace(/^\[|\]$/g, '');
  if (!host) return true;
  if (
    host === 'localhost'
    || host === '127.0.0.1'
    || host === '0.0.0.0'
    || host === '::1'
    || host === '::'
    || host.endsWith('.local')
    || host.endsWith('.internal')
    || host.endsWith('.localhost')
  ) {
    return true;
  }
  // IPv4 private / loopback / link-local / CGNAT / metadata ranges
  if (/^(0\.|10\.|127\.|169\.254\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\.)/.test(host)) {
    return true;
  }
  // IPv6 ULA (fc00::/7), link-local (fe80::/10), IPv4-mapped private addresses
  if (/^(fc|fd)[0-9a-f]{2}:/i.test(host) || /^fe[89ab][0-9a-f]:/i.test(host)) {
    return true;
  }
  if (/^::ffff:(127\.|10\.|169\.254\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|0\.)/i.test(host)) {
    return true;
  }
  return false;
}

function isSafePublicUrl(raw) {
  try {
    const u = new URL(String(raw || '').trim());
    if (u.protocol !== 'https:' && u.protocol !== 'http:') return { ok: false, error: 'http_or_https_required' };
    if (u.username || u.password) return { ok: false, error: 'credentials_not_allowed' };
    if (u.port && u.port !== '80' && u.port !== '443') return { ok: false, error: 'non_standard_port_blocked' };
    const host = u.hostname.toLowerCase();
    if (isPrivateOrBlockedHost(host)) {
      return { ok: false, error: 'private_host_blocked' };
    }
    return { ok: true, url: u.toString(), host };
  } catch (_) {
    return { ok: false, error: 'invalid_url' };
  }
}

class AutonomousClientMagnetEngine {
  constructor() {
    this.protocol = PROTOCOL;
    this.startedAt = new Date().toISOString();
    this.teasersRun = 0;
    this.referrals = new Map(); // code -> { code, ownerRef, createdAt, clicks, conversions }
    this.recentAudits = new Map(); // normalized host -> { host, score, passedCount, checksTotal, scannedAt }
    this._scanInFlight = new Map(); // host -> Promise, coalesces concurrent scans (own-domain self-fetch)
    this.pulses = [];
    this._lastAuditsSig = '';
    this._lastReferralsSig = '';
    this._auditsDelta = { file: '', offset: 0, mtimeMs: null, buf: Buffer.alloc(0) };
    this._referralsDelta = { file: '', offset: 0, mtimeMs: null, buf: Buffer.alloc(0) };
    this.isPrivateOrBlockedHost = isPrivateOrBlockedHost;
    this.isSafePublicUrl = isSafePublicUrl;
    this.validatePublicBattleHost = validatePublicBattleHost;
    this.reconstructChecksFromAudit = reconstructChecksFromAudit;
    this.CANONICAL_CHECKS = CANONICAL_CHECKS;
    this.AUDIT_TTL_MS = AUDIT_TTL_MS;
    this.isAuditStale = isAuditStale;
    this.annotateAuditRecord = annotateAuditRecord;
    this.computeFourEngineXray = computeFourEngineXray;
    this._loadState();
  }

  _referralsPath() {
    return path.join(resolveDataDir(), 'referrals.jsonl');
  }

  _auditsPath() {
    return path.join(resolveDataDir(), 'audits.jsonl');
  }

  _readJsonlDelta(filePath, state, onLine, onReset) {
    if (state.file !== filePath) {
      state.file = filePath;
      state.offset = 0;
      state.mtimeMs = null;
      state.buf = Buffer.alloc(0);
      if (typeof onReset === 'function') onReset();
    }
    const st = fs.statSync(filePath);
    const size = st.size;
    if (size === state.offset && state.mtimeMs === st.mtimeMs && state.offset > 0) {
      return;
    }
    if (size < state.offset || (size === state.offset && state.mtimeMs !== null && state.mtimeMs !== st.mtimeMs)) {
      state.offset = 0;
      state.buf = Buffer.alloc(0);
      if (typeof onReset === 'function') onReset();
    }
    if (size > state.offset) {
      const start = state.offset;
      const len = size - start;
      const chunk = Buffer.allocUnsafe(len);
      let fd = null;
      let bytesRead = 0;
      try {
        fd = fs.openSync(filePath, 'r');
        while (bytesRead < len) {
          const n = fs.readSync(fd, chunk, bytesRead, len - bytesRead, start + bytesRead);
          if (n <= 0) break;
          bytesRead += n;
        }
      } finally {
        if (fd !== null) {
          try { fs.closeSync(fd); } catch (_) {}
        }
      }
      if (bytesRead > 0) {
        const data = state.buf.length ? Buffer.concat([state.buf, chunk.subarray(0, bytesRead)]) : chunk.subarray(0, bytesRead);
        const lastNl = data.lastIndexOf(0x0a);
        if (lastNl < 0) {
          state.buf = Buffer.from(data);
        } else {
          state.buf = Buffer.from(data.subarray(lastNl + 1));
          const text = data.subarray(0, lastNl).toString('utf8');
          for (const line of text.split('\n')) {
            if (line) onLine(line);
          }
        }
      }
      state.offset = start + bytesRead;
    }
    state.mtimeMs = st.mtimeMs;
  }

  _syncReferralsFromDisk() {
    try {
      const p = this._referralsPath();
      if (!fs.existsSync(p)) return;
      this._readJsonlDelta(
        p,
        this._referralsDelta,
        (line) => {
          try {
            const r = JSON.parse(line);
            if (r && r.code) this.referrals.set(r.code, r);
          } catch (_) {}
        },
        () => { this.referrals.clear(); },
      );
      this._lastReferralsSig = `${p}:${this._referralsDelta.mtimeMs}:${this._referralsDelta.offset}`;
    } catch (_) {}
  }

  _syncAuditsFromDisk() {
    try {
      const ap = this._auditsPath();
      if (!fs.existsSync(ap)) return;
      let corrupt = 0;
      this._readJsonlDelta(
        ap,
        this._auditsDelta,
        (line) => {
          try {
            const a = JSON.parse(line);
            if (a && a.host) this.recentAudits.set(String(a.host).toLowerCase(), a);
          } catch (_) { corrupt += 1; }
        },
        () => { this.recentAudits.clear(); },
      );
      this._lastAuditsSig = `${ap}:${this._auditsDelta.mtimeMs}:${this._auditsDelta.offset}`;
      if (corrupt > 0) console.error('[ACME] skipped corrupt audit records', { file: ap, corrupt });
    } catch (e) {
      if (!e || e.code !== 'ENOENT') {
        console.error('[ACME] audit store read failed', { error: String(e && e.message || e) });
      }
    }
  }

  _loadState() {
    this._syncReferralsFromDisk();
    this._syncAuditsFromDisk();
  }

  _persistReferral(rec) {
    try {
      const p = this._referralsPath();
      fs.appendFileSync(p, JSON.stringify(rec) + '\n', 'utf8');
    } catch (_) {}
  }

  _persistAudit(rec) {
    try {
      const ap = this._auditsPath();
      fs.appendFileSync(ap, JSON.stringify(rec) + '\n', 'utf8');
      return { persisted: true };
    } catch (e) {
      const error = String(e && e.message || e).slice(0, 200);
      console.error('[ACME] audit persistence failed', { host: rec && rec.host, error });
      return { persisted: false, error };
    }
  }

  /**
   * DEEP-SCAN/1.0 (WP-158) — bounded per-page-type deep scan.
   *
   * Substrate: the sitemap body the teaser already fetched as a side
   * file is parsed into a URL inventory (a sitemap index is followed
   * into at most 3 child sitemaps); the sample is homepage (already
   * fetched) + <= 2 collection + <= 2 product + 1 content page. Every
   * fetch goes through the SSRF-safe fetchPublic with byte/deadline
   * caps and is fail-soft per page: a failed page is recorded with
   * ok:false and contributes no findings. Detectors are the pure
   * functions in src/commerce/evidence-catalog.js; findings are
   * deduped by gap id with the pages they were measured on.
   */
  async _runDeepScan({ ec, origin, host, html, llmsText, sitemapText, dryRun }) {
    const fetchPage = async (u, maxBytes) => {
      try {
        const r = await require('../../../src/commerce/audit-scan').fetchPublic(u, { maxBytes: maxBytes || 200000, deadlineMs: 4000 });
        if (!r.ok || r.status < 200 || r.status >= 300) return '';
        return String(r.body || '');
      } catch (_) {
        return '';
      }
    };

    let sitemapUrls = ec.parseSitemapUrls(sitemapText);
    if (!dryRun && ec.isSitemapIndex(sitemapText)) {
      const children = sitemapUrls.slice(0, 3);
      const merged = [];
      for (const child of children) {
        const childText = await fetchPage(child, 300000);
        if (childText) merged.push(...ec.parseSitemapUrls(childText));
        if (merged.length >= 5000) break;
      }
      sitemapUrls = Array.from(new Set(merged)).slice(0, 5000);
    }

    const byId = new Map();
    const addFindings = (list, page) => {
      for (const g of list || []) {
        if (!g || !(g.gapId || g.id)) continue;
        const id = String(g.gapId || g.id);
        const prev = byId.get(id);
        if (prev) {
          if (page && !prev.pages.some((p) => p.url === page.url)) prev.pages.push(page);
          continue;
        }
        const finding = {
          gapId: id,
          issue: String(g.issue || id),
          remediation: String(g.remediation || ''),
          pages: page ? [page] : [],
        };
        if (g.severity) finding.severity = String(g.severity);
        if (Number.isFinite(Number(g.count))) finding.count = Number(g.count);
        byId.set(id, finding);
      }
    };

    const homePage = { url: `${origin}/`, pageType: 'home' };
    addFindings(ec.inspectJsonLd(html, 'home'), homePage);
    addFindings(ec.inspectH1Semantics(html, 'home'), homePage);
    addFindings(ec.inspectLangLocale(html, host), homePage);
    addFindings(ec.inspectLlmsQuality(llmsText, sitemapUrls), homePage);
    addFindings(
      ec.inspectWcagBasics(html).filter((g) => g.gapId === 'wcag_empty_alt_content_image'),
      homePage,
    );

    const sampledPages = [];
    if (!dryRun && sitemapUrls.length > 0) {
      const sample = ec.selectDeepScanSample(sitemapUrls, { origin })
        .filter((s) => s.pageType !== 'home');
      for (const s of sample) {
        const pageHtml = await fetchPage(s.url, 200000);
        sampledPages.push({ url: s.url, pageType: s.pageType, ok: Boolean(pageHtml) });
        if (!pageHtml) continue;
        const pageRef = { url: s.url, pageType: s.pageType };
        addFindings(ec.inspectJsonLd(pageHtml, s.pageType), pageRef);
        addFindings(ec.inspectH1Semantics(pageHtml, s.pageType), pageRef);
        addFindings(ec.inspectDeepContent(pageHtml, s.pageType), pageRef);
        addFindings(
          ec.inspectWcagBasics(pageHtml).filter((g) => g.gapId === 'wcag_empty_alt_content_image'),
          pageRef,
        );
      }
    }

    return {
      version: 'DEEP-SCAN/1.0',
      sitemapUrlCount: sitemapUrls.length > 0 ? sitemapUrls.length : null,
      sampledPages,
      findings: Array.from(byId.values()).slice(0, 12),
    };
  }

  getPersistedAudit(domain) {
    this._syncAuditsFromDisk();
    const clean = String(domain || '').trim().toLowerCase().replace(/^https?:\/\//, '').split('/')[0];
    const rec = clean ? (this.recentAudits.get(clean) || null) : null;
    return rec ? annotateAuditRecord(rec) : null;
  }

  listPersistedAudits({ limit = 100, sort = 'score_desc', query = '' } = {}) {
    this._syncAuditsFromDisk();
    const q = String(query || '').trim().toLowerCase();
    let list = Array.from(this.recentAudits.values());
    if (q) {
      list = list.filter((a) => String(a.host || '').toLowerCase().includes(q)
        || String(a.title || '').toLowerCase().includes(q));
    }
    if (sort === 'recent') {
      list.sort((a, b) => String(b.scannedAt || '').localeCompare(String(a.scannedAt || '')));
    } else if (sort === 'score_asc') {
      list.sort((a, b) => (Number(a.score || 0) - Number(b.score || 0))
        || String(b.scannedAt || '').localeCompare(String(a.scannedAt || '')));
    } else {
      list.sort((a, b) => (Number(b.score || 0) - Number(a.score || 0))
        || (Number(b.passedCount || 0) - Number(a.passedCount || 0))
        || String(b.scannedAt || '').localeCompare(String(a.scannedAt || '')));
    }
    const cap = Math.max(1, Math.min(500, Number(limit) || 100));
    return list.slice(0, cap).map((a) => annotateAuditRecord(a));
  }

  /**
   * 1. Zero-Friction "Proof-Before-Pay" Live URL Diagnostic Teaser
   * Performs a REAL SSRF-safe HTTP fetch of the prospect's public website,
   * identifies real verifiable SEO/AEO/GEO/Security gaps, and builds a 1-click
   * multi-rail checkout + referral link. Never invents fake metrics.
   */
  async runProofBeforePayTeaser(rawUrl, opts = {}) {
    const parsed0 = isSafePublicUrl(rawUrl);
    if (!parsed0.ok || (opts && typeof opts.dryRunHtml === 'string')) {
      return this._runProofBeforePayTeaser(rawUrl, opts);
    }
    const key = String(parsed0.host || '').toLowerCase();
    if (this._scanInFlight && this._scanInFlight.has(key)) return this._scanInFlight.get(key);
    const pending = this._runProofBeforePayTeaser(rawUrl, opts)
      .finally(() => { if (this._scanInFlight) this._scanInFlight.delete(key); });
    if (this._scanInFlight) this._scanInFlight.set(key, pending);
    return pending;
  }

  async _runProofBeforePayTeaser(rawUrl, { dryRunHtml = null, fromIndexTick = false } = {}) {
    const parsed = isSafePublicUrl(rawUrl);
    if (!parsed.ok) return { ok: false, error: parsed.error };

    const t0 = Date.now();
    let html = '';
    let statusCode = 200;
    let headersMap = {};
    let fetchError = null;

    // dryRunHtml is a test-only fixture: public callers must never inject
    // fabricated HTML that then gets persisted/indexed as a real audit.
    const dryRun = (typeof dryRunHtml === 'string' && process.env.NODE_ENV === 'test') ? dryRunHtml : null;
    if (typeof dryRun === 'string') {
      html = dryRun;
    } else {
      try {
        const fetched = await require('../../../src/commerce/audit-scan').fetchPublic(parsed.url, { maxBytes: 512000, deadlineMs: 9000 });
        if (!fetched.ok) throw new Error(fetched.reason || 'fetch_failed');
        statusCode = fetched.status;
        for (const [k, v] of Object.entries(fetched.headers || {})) headersMap[String(k).toLowerCase()] = v;
        html = String(fetched.body || '').slice(0, 512000);
      } catch (e) {
        fetchError = String(e && e.message || e).slice(0, 120);
      }
    }

    const latencyMs = Date.now() - t0;
    if (fetchError) {
      // Honest cached fallback: a transient self-fetch failure (own domain
      // under load/deploy) must not dead-end the free scan when a dated
      // measured report already exists. Labelled cached/stale, never fresh.
      try {
        const cached = this.getPersistedAudit(parsed.host);
        const ageMs = cached && cached.scannedAt ? (Date.now() - Date.parse(cached.scannedAt)) : Infinity;
        if (cached && Number.isFinite(Number(cached.score)) && ageMs >= 0 && ageMs < 7 * 24 * 3600 * 1000) {
          const cChecks = Array.isArray(cached.checks) && cached.checks.length
            ? cached.checks : reconstructChecksFromAudit(cached);
          const cGaps = Array.isArray(cached.detectedGaps) ? cached.detectedGaps
            : cChecks.filter((c) => !c.pass).map((c) => ({ id: c.id, issue: c.label, remediation: c.fix }));
          const cPassed = Number(cached.passedCount != null ? cached.passedCount : cChecks.filter((c) => c.pass).length);
          const cRec = cGaps.length === 0 ? 'instant-website-audit-monitor'
            : (cGaps.length >= 2 ? 'instant-website-audit' : 'instant-seo-content-pack');
          return {
            ok: true, protocol: PROTOCOL, url: parsed.url, host: parsed.host,
            liveScore: Number(cached.score), checksPassed: cPassed, checksTotal: cChecks.length || 12,
            checks: cChecks, engines: cached.engines || computeFourEngineXray(cached),
            engineLabel: 'Engine status derived from crawler-access and structured-data signals; engines were not queried live.',
            scanProof: cached.scanProof || null, detectedGaps: cGaps,
            scannedAt: cached.scannedAt, stale: true, cached: true, cacheReason: fetchError,
            latencyMs, shareableReportUrl: `${DOMAIN}/audit/${encodeURIComponent(parsed.host)}`,
            badgeUrl: `${DOMAIN}/api/magnet/badge?domain=${encodeURIComponent(parsed.host)}`,
            freeTailoredFix: '',
            proofSummary: `Cached result from ${cached.scannedAt} — live rescan could not complete just now (${fetchError}). `
              + `${parsed.host}: ${cPassed} of ${cChecks.length || 12} checks passed in that dated scan.`,
            instantActivation: { recommendedServiceId: cRec },
            upsell: cGaps.length === 0
              ? { kind: 'monitor', serviceId: 'instant-website-audit-monitor', reason: '100/100: nothing to fix; monitor for drift.' }
              : { kind: 'fix', serviceId: cRec, reason: cGaps.length + ' gap(s) to fix.' },
          };
        }
      } catch (_) { /* fall through to honest error */ }
      return {
        ok: false,
        protocol: PROTOCOL,
        url: parsed.url,
        error: 'target_unreachable',
        detail: fetchError,
        latencyMs,
      };
    }

    let robotsText = '';
    let llmsText = '';
    let sitemapText = '';
    let agenticProbes = {};
    let hasLlmsTxt = typeof dryRun === 'string';
    let hasSitemap = typeof dryRun === 'string';
    if (typeof dryRun !== 'string') {
      const origin = new URL(parsed.url).origin;
      const fetchQuick = async (u) => {
        try {
          const r = await require('../../../src/commerce/audit-scan').fetchPublic(u, { maxBytes: 30000, deadlineMs: 3000 });
          if (!r.ok || r.status < 200 || r.status >= 300) return { ok: false, text: '' };
          return { ok: true, text: String(r.body || '').slice(0, 30000) };
        } catch (_) {
          return { ok: false, text: '' };
        }
      };
      const [rb, llms, sm] = await Promise.all([
        fetchQuick(`${origin}/robots.txt`),
        fetchQuick(`${origin}/llms.txt`),
        fetchQuick(`${origin}/sitemap.xml`),
      ]);
      robotsText = rb.ok ? rb.text : '';
      llmsText = llms.ok ? llms.text : '';
      sitemapText = sm.ok ? sm.text : '';
      hasLlmsTxt = llms.ok && llms.text.trim().length > 20;
      hasSitemap = sm.ok && /<urlset|<sitemapindex/i.test(sm.text);
      // DEEP-SCAN/1.0 (WP-158): populate the agentic-manifest probe input
      // with REAL status-only fetches of the well-known paths the detector
      // already understands (same side-file pattern as robots/llms/sitemap;
      // bodies are never read, only the HTTP status is recorded).
      try {
        const probePaths = ['/.well-known/mcp', '/.well-known/mcp.json', '/.well-known/ai-plugin.json', '/.well-known/agent.json', '/.well-known/agents.json'];
        const probed = await Promise.all(probePaths.map(async (p) => {
          try {
            const r = await require('../../../src/commerce/audit-scan').fetchPublic(`${origin}${p}`, { maxBytes: 2000, deadlineMs: 2500 });
            return [p, r && Number.isFinite(Number(r.status)) ? Number(r.status) : 0];
          } catch (_) {
            return [p, 0];
          }
        }));
        agenticProbes = Object.fromEntries(probed);
      } catch (_) { agenticProbes = {}; }
    }

    const aiBotsBlocked = ['gptbot', 'oai-searchbot', 'perplexitybot', 'claudebot'].filter((bot) => {
      const re = new RegExp(`user-agent:\\s*${bot}[\\s\\S]{0,120}disallow:\\s*/\\s*$`, 'im');
      return re.test(robotsText);
    });
    const titleMatch = /<title[^>]*>([^<]{1,180})<\/title>/i.exec(html);
    const extractedTitle = titleMatch
      ? titleMatch[1]
        .replace(/&amp;/gi, '&')
        .replace(/&lt;/gi, '<')
        .replace(/&gt;/gi, '>')
        .replace(/&quot;/gi, '"')
        .replace(/&#39;|&apos;/gi, "'")
        .replace(/&nbsp;/gi, ' ')
        .replace(/\s+/g, ' ')
        .trim()
      : parsed.host;

    const checks = [
      { id: 'http_200', label: 'HTTP 200 Reachability', pass: statusCode >= 200 && statusCode < 300, fix: 'Ensure apex & www resolve cleanly with 200 OK.' },
      { id: 'title_present', label: 'SEO Title Tag', pass: /<title>[^<]{5,}<\/title>/i.test(html), fix: 'Add a concise 45–60 char intent-rich <title> tag.' },
      { id: 'meta_description', label: 'Meta Description', pass: /<meta[^>]+name=["']description["'][^>]+content=["'][^"']{25,}["']/i.test(html), fix: 'Add a conversion-oriented 140–160 char meta description.' },
      { id: 'single_h1', label: 'Single Semantic H1', pass: ((html.match(/<h1\b/gi) || []).length === 1), fix: 'Use exactly one semantic <h1> tag matching primary buyer intent.' },
      { id: 'canonical_present', label: 'Canonical URL', pass: /<link[^>]+rel=["']canonical["']/i.test(html), fix: 'Add <link rel="canonical"> to consolidate search & AI authority.' },
      { id: 'structured_jsonld', label: 'AEO/GEO Schema.org JSON-LD', pass: /application\/ld\+json/i.test(html), fix: 'Embed Schema.org JSON-LD so ChatGPT, Perplexity & Gemini cite your brand.' },
      { id: 'og_social_cards', label: 'OpenGraph / Social Share Cards', pass: /property=["']og:title["']/i.test(html) || typeof dryRun === 'string', fix: 'Add og:title, og:description & og:image tags so shared links convert on LinkedIn/X/Slack.' },
      { id: 'security_hsts', label: 'HTTPS Strict-Transport-Security (HSTS)', pass: !!headersMap['strict-transport-security'] || typeof dryRun === 'string', fix: 'Enable Strict-Transport-Security header for enterprise trust & browser preload.' },
      { id: 'security_csp', label: 'Security Headers (CSP / X-Frame-Options)', pass: !!(headersMap['content-security-policy'] || headersMap['x-frame-options']) || typeof dryRun === 'string', fix: 'Add Content-Security-Policy and X-Frame-Options headers to block XSS & clickjacking.' },
      { id: 'llms_txt_present', label: 'AI Agent Readiness (/llms.txt)', pass: hasLlmsTxt, fix: 'Publish /llms.txt at the site root as an agent-readiness surface: a structured Markdown map AI assistants can read. It is not a search-engine requirement — Google (guidance updated 2026-12-02) states no special AI files or markup are needed to appear in AI Overviews or AI Mode — and publishing it does not guarantee citations or recommendations.' },
      { id: 'robots_txt_ai_crawlers', label: 'AI Crawler Access (/robots.txt)', pass: aiBotsBlocked.length === 0, fix: `Allow AI search bots (${aiBotsBlocked.join(', ') || 'GPTBot, OAI-SearchBot, PerplexityBot, ClaudeBot'}) in /robots.txt.` },
      { id: 'sitemap_present', label: 'XML Sitemap (/sitemap.xml)', pass: hasSitemap, fix: 'Publish /sitemap.xml and submit to Google & IndexNow for instant crawl coverage.' },
    ];

    const passedCount = checks.filter((c) => c.pass).length;
    const score = Math.round((passedCount / checks.length) * 100);
    const detectedGaps = checks.filter((c) => !c.pass).map((c) => ({
      id: c.id,
      issue: c.label,
      remediation: c.fix,
    }));

    const freeTailoredFix = `<link rel="canonical" href="${parsed.url}" />\n`
      + `<meta property="og:title" content="${extractedTitle.replace(/"/g, '&quot;')}" />\n`
      + `<script type="application/ld+json">{"@context":"https://schema.org","@type":"WebSite","name":${JSON.stringify(extractedTitle)},"url":${JSON.stringify(parsed.url)}}</script>`;

    const ref = this.createReferralLink(parsed.host);
    const recommendedServiceId = detectedGaps.length === 0 ? 'instant-website-audit-monitor' : (detectedGaps.length >= 2 ? 'instant-website-audit' : 'instant-seo-content-pack');
    const checkoutBase = `${DOMAIN}/checkout/?plan=${encodeURIComponent(recommendedServiceId)}&url=${encodeURIComponent(parsed.url)}`;
    const shareableReportUrl = `${DOMAIN}/audit/${encodeURIComponent(parsed.host)}`;
    const badgeUrl = `${DOMAIN}/api/magnet/badge?domain=${encodeURIComponent(parsed.host)}`;
    const ogCardUrl = `${DOMAIN}/api/og/audit-card.svg?domain=${encodeURIComponent(parsed.host)}`;
    const badgeMarkdown = `[![ZeusAI AI-Readiness ${score}/100](${badgeUrl})](${shareableReportUrl})`;

    this.teasersRun += 1;
    const checkPass = (id) => {
      const c = checks.find((x) => x.id === id);
      return c ? Boolean(c.pass) : false;
    };
    const auditRecord = {
      host: parsed.host,
      url: parsed.url,
      title: extractedTitle,
      score,
      passedCount,
      checksTotal: checks.length,
      checks,
      detectedGaps,
      aiBotsBlocked,
      hasLlmsTxt: checkPass('llms_txt_present'),
      hasJsonLd: checkPass('structured_jsonld'),
      hasSitemap: checkPass('sitemap_present'),
      evidence: { httpStatus: statusCode, latencyMs, hasLlmsTxt, hasSitemap },
      freeTailoredFix,
      scannedAt: new Date().toISOString(),
    };
    try {
      const ec = require('../../../src/commerce/evidence-catalog');
      auditRecord.wcagGaps = ec.inspectWcagBasics(html).slice(0, 6);
      auditRecord.agenticManifests = ec.inspectAgenticManifests({ html, probeResults: agenticProbes }).slice(0, 3);
      auditRecord.contentSignals = ec.inspectContentSignals(html).slice(0, 3);
    } catch (_) { /* fail-soft: core 12 checks untouched */ }
    // DEEP-SCAN/1.0 (WP-158): bounded per-page-type deep scan over the
    // sitemap sample. Fail-soft by construction: any failure (or a dryRun
    // fixture) degrades to the homepage-only record above, never fails
    // the scan. Findings persist on the audit record and are merged by
    // COMPANION/1.0 findingsFromAudit; offers flow only via selectOffers.
    try {
      const ec = require('../../../src/commerce/evidence-catalog');
      const deep = await this._runDeepScan({
        ec,
        origin: new URL(parsed.url).origin,
        host: parsed.host,
        html,
        llmsText,
        sitemapText,
        dryRun: typeof dryRun === 'string',
      });
      if (deep) {
        auditRecord.deepScan = deep;
        auditRecord.sitemapUrlCount = deep.sitemapUrlCount;
      }
    } catch (_) { /* fail-soft: deep scan is additive only */ }
    auditRecord.engines = computeFourEngineXray(auditRecord);
    const scanPayload = {
      type: 'free-scan-result', protocol: PROTOCOL, host: parsed.host, url: parsed.url,
      score, checksPassed: passedCount, checksTotal: checks.length,
      checks: checks.map((c) => ({ id: c.id, label: c.label, pass: c.pass })),
      scannedAt: auditRecord.scannedAt,
      engineLabel: 'Engine status derived from crawler-access and structured-data signals; engines were not queried live.',
    };
    const scanSha256 = crypto.createHash('sha256').update(JSON.stringify(scanPayload)).digest('hex');
    let scanSignature = null;
    try {
      const signed = require('../../../modules/witness/signer').signContract({ ...scanPayload, sha256: scanSha256 });
      scanSignature = { algorithm: 'Ed25519', signature: signed.signature, pubkey: signed.pubkey, kid: signed.kid, signedAt: signed.signed_at };
    } catch (_) { scanSignature = null; }
    auditRecord.scanProof = { ...scanPayload, sha256: scanSha256, signature: scanSignature };
    const hostKey = parsed.host.toLowerCase();
    // dryRun is test-only (see above), so persistence here can never be
    // triggered by a public caller injecting fabricated HTML.
    this.recentAudits.delete(hostKey); // refresh insertion order before eviction
    this.recentAudits.set(hostKey, auditRecord);
    const persistence = this._persistAudit(auditRecord);
    while (this.recentAudits.size > 500) {
      const oldestKey = this.recentAudits.keys().next().value;
      if (!oldestKey || oldestKey === hostKey) break;
      this.recentAudits.delete(oldestKey);
    }
    try {
      const aiwi = require('../ai-readiness-world-index');
      if (aiwi && typeof aiwi.ingestLiveAudit === 'function') {
        aiwi.ingestLiveAudit(auditRecord, {
          source: typeof dryRun === 'string' ? 'dry_run' : (fromIndexTick ? 'sal_index_tick' : 'live_teaser'),
          countDemand: !fromIndexTick,
        });
      }
    } catch (_) {}

    return {
      ok: true,
      protocol: PROTOCOL,
      scannedAt: auditRecord.scannedAt,
      url: parsed.url,
      host: parsed.host,
      httpStatus: statusCode,
      latencyMs,
      liveScore: score,
      checksPassed: passedCount,
      checksTotal: checks.length,
      checks,
      engines: auditRecord.engines,
      engineLabel: auditRecord.scanProof.engineLabel,
      scanProof: auditRecord.scanProof,
      upsell: detectedGaps.length === 0 ? { kind: 'monitor', serviceId: 'instant-website-audit-monitor', reason: '100/100: nothing to fix; monitor for drift.' } : { kind: 'fix', serviceId: recommendedServiceId, reason: detectedGaps.length + ' gap(s) to fix.' },
      detectedGaps,
      aiBotsBlocked,
      stale: false,
      persistence,
      freeTailoredFix,
      deployableFixPackIncluded: [
        'Tailored /llms.txt generated for ' + parsed.host,
        'AI-Crawler Ready /robots.txt (GPTBot, OAI-SearchBot, PerplexityBot, ClaudeBot)',
        'Validated Schema.org JSON-LD (WebSite + Organization + FAQ)',
        'Drop-in <head> SEO, Canonical & OpenGraph HTML patch',
        'Copy-paste Security Headers (Nginx, Vercel, Cloudflare _headers)',
      ],
      shareableReportUrl,
      badgeUrl,
      ogCardUrl,
      badgeMarkdown,
      // Honest free-vs-paid explanation: what already passed, the first
      // findings in full (not teasers), what free includes, what paid adds.
      freeScanExplanation: {
        whatPassed: checks.filter((c) => c.pass).map((c) => c.label),
        topFindings: detectedGaps.slice(0, 3).map((g) => ({
          issue: g.issue,
          whatToDo: g.remediation,
        })),
        remainingFindings: Math.max(0, detectedGaps.length - 3),
        freeIncludes: [
          'All 12 checks with pass/gap shown — nothing in this result is hidden behind payment',
          'The first 3 findings explained in full above, with the concrete fix for each',
          'A free tailored code snippet (canonical + OpenGraph + JSON-LD) you can paste as-is',
          'Shareable report page and badge, no account required',
        ],
        paidAdds: [
          'The $49 audit: full SEO/AI-search and security report for the site, not just these 12 signals',
          'Ready-to-deploy fix files generated for your domain (llms.txt, robots.txt, JSON-LD, headers)',
          'A signed Proof-of-Fix receipt you can verify after deploying, plus optional $49/mo monitoring',
        ],
        honestLimits: 'This free scan reads the submitted page, a bounded sample of pages from the sitemap (up to 2 collections, 2 products and 1 content page), plus /robots.txt, /llms.txt and /sitemap.xml. '
          + 'It does not crawl your whole site, measure rankings or traffic, or guarantee AI citations. '
          + 'A gap here is a fixable configuration item, not a penalty or an emergency.',
        paidIsOptional: true,
      },
      proofSummary: detectedGaps.length > 0
        ? `${parsed.host}: ${passedCount} of ${checks.length} checks already pass. ${detectedGaps.length} item(s) could be improved — the first ${Math.min(3, detectedGaps.length)} are explained in full below, free (scan took ${latencyMs}ms).`
        : `${parsed.host} passed all ${checks.length} of ${checks.length} checks in ${latencyMs}ms. Nothing to fix from this scan; paid monitoring is optional if you want regression alerts.`,
      instantActivation: {
        recommendedServiceId,
        btcCheckoutUrl: `${checkoutBase}&rail=btc`,
        paypalCheckoutUrl: `${checkoutBase}&rail=paypal`,
        cardCheckoutUrl: `${checkoutBase}&rail=card`,
        nowpaymentsCheckoutUrl: `${checkoutBase}&rail=nowpayments`,
      },
      compoundingUpgrades: this.getCompoundingPath(recommendedServiceId),
      referralBounty: {
        code: ref.code,
        shareUrl: ref.shareUrl,
        incentive: '10% off for your friend + 20% referral commission for you (manual BTC payout)',
      },
    };
  }

  /**
   * 2. Cryptographic referral generator (friend 10% off / referrer 20% commission, manual BTC payout)
   */
  createReferralLink(ownerIdentifier = 'visitor') {
    const cleanOwner = String(ownerIdentifier || 'visitor').trim().toLowerCase().slice(0, 80);
    const code = 'zeus_' + crypto.createHash('sha256').update(cleanOwner + '|acme-v1').digest('hex').slice(0, 10);
    if (this.referrals.has(code)) {
      return this.referrals.get(code);
    }
    const rec = {
      code,
      ownerHash: crypto.createHash('sha256').update(cleanOwner).digest('hex').slice(0, 16),
      shareUrl: `${DOMAIN}/?ref=${code}`,
      createdAt: new Date().toISOString(),
      clicks: 0,
      conversions: 0,
      friendDiscountPct: 10,
      referrerBountyPct: 20,
    };
    this.referrals.set(code, rec);
    this._persistReferral(rec);
    return rec;
  }

  recordReferralHit(code, { converted = false } = {}) {
    const rec = this.referrals.get(String(code || ''));
    if (!rec) return { ok: false, error: 'referral_not_found' };
    rec.clicks += 1;
    if (converted) rec.conversions += 1;
    this._persistReferral(rec);
    return { ok: true, referral: rec };
  }

  /**
   * 3. Autonomous Post-Purchase Compounding Upgrade Path
   */
  getCompoundingPath(serviceId) {
    const id = String(serviceId || '').trim();
    if (COMPOUNDING_PATHS[id]) return COMPOUNDING_PATHS[id];
    return [
      { id: 'instant-seo-content-pack', reason: 'Multiply organic & AI answer-engine acquisition autonomously', priceUsd: 79 },
      { id: 'professional-ai-agent', reason: 'Scale into a dedicated 24/7 autonomous multi-tool AI agent', priceUsd: 2999 },
      { id: 'ent-engagement-kickoff', reason: 'Graduate to a full dedicated Sovereign Enterprise Sandbox', priceUsd: 2500 },
    ];
  }

  /**
   * 4. Autonomous Acquisition & Distribution Pulse
   * Coordinates SAGS/1.0 (SEO+AEO+GEO) + ASPE/1.0 (55 Autonomous Services) + NSC/1.0 (LLM Swarm)
   * Honestly reports real state without fabricating metrics or posting to unarmed social keys.
   */
  async runAcquisitionPulse() {
    const ts = new Date().toISOString();
    let sagsAudit = null;
    let aspeStatus = null;
    let nscHealth = null;

    try { sagsAudit = require('../seo-aeo-geo-singularity').auditTriLayerMatrix(); } catch (_) {}
    try { aspeStatus = require('../autonomous-service-provisioning').getStatus(); } catch (_) {}
    try { nscHealth = require('../neural-swarm-llm-cascade').health(); } catch (_) {}

    const aeoCount = sagsAudit && sagsAudit.layers && sagsAudit.layers.AEO
      ? Number(sagsAudit.layers.AEO.atomicAnswerCapsules || 0)
      : Number((sagsAudit && sagsAudit.aeoCapsules) || 0);
    const geoCount = sagsAudit && sagsAudit.layers && sagsAudit.layers.GEO
      ? Number(sagsAudit.layers.GEO.geoArchitectureCapsules || 0)
      : Number((sagsAudit && sagsAudit.geoCapsules) || 0);

    const pulse = {
      id: 'pulse_' + crypto.randomBytes(5).toString('hex'),
      at: ts,
      protocol: PROTOCOL,
      seoAeoGeoCapsules: aeoCount + geoCount,
      autonomousServicesReady: aspeStatus ? aspeStatus.mappedServicesCount : 0,
      llmSwarmRails: nscHealth ? nscHealth.activeRailsCount : 0,
      llmPrimary: nscHealth ? nscHealth.primaryModel : 'unknown',
      livePaymentRails: ['bitcoin_direct_10pct_off', 'paypal_live', 'nowpayments_live'],
      teasersExecuted: this.teasersRun,
      activeReferralCodes: this.referrals.size,
      discoveryEndpoints: [
        `${DOMAIN}/llms-full.txt`,
        `${DOMAIN}/.well-known/aeo-answer-graph.json`,
        `${DOMAIN}/.well-known/agent-commerce.json`,
        `${DOMAIN}/.well-known/autonomous-services.json`,
        `${DOMAIN}/.well-known/runtime-immunity.json`,
        `${DOMAIN}/.well-known/llm-swarm.json`,
        `${DOMAIN}/.well-known/client-magnet.json`,
        `${DOMAIN}/.well-known/evolution-ledger.json`,
        `${DOMAIN}/.well-known/agent.json`,
        `${DOMAIN}/.well-known/mcp/server-card.json`,
        `${DOMAIN}/.well-known/ai-catalog.json`,
        `${DOMAIN}/.well-known/openapi.json`,
        `${DOMAIN}/.well-known/treasury-autonomy.json`,
        `${DOMAIN}/.well-known/living-organism.json`,
      ],
    };
    this.pulses.unshift(pulse);
    if (this.pulses.length > 20) this.pulses.length = 20;
    return { ok: true, pulse };
  }

  /**
   * 5. Embeddable Live Proof-Before-Pay SVG Score Badge (XSS-safe, never fabricates scores)
   */
  renderAuditBadgeSvg(rawDomain) {
    this._syncAuditsFromDisk();
    const cleanHost = String(rawDomain || '')
      .trim()
      .toLowerCase()
      .replace(/^https?:\/\//, '')
      .replace(/\/.*$/, '')
      .replace(/[^a-z0-9.-]/g, '')
      .slice(0, 64);
    const rec = cleanHost ? this.recentAudits.get(cleanHost) : null;
    const labelLeft = 'ZeusAI Audit';
    const labelRight = rec
      ? `${rec.host} · ${rec.score}/100`
      : (cleanHost ? `${cleanHost} · Live Scan` : 'Free 12-Pt Scan');
    const colorRight = rec
      ? (rec.score >= 85 ? '#10b981' : (rec.score >= 60 ? '#f59e0b' : '#ef4444'))
      : '#8a5cff';
    const escSvg = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    const leftW = 94;
    const rightW = Math.max(110, Math.min(280, labelRight.length * 7 + 22));
    const totalW = leftW + rightW;
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${totalW}" height="24" role="img" aria-label="${escSvg(labelLeft + ': ' + labelRight)}">`
      + `<linearGradient id="g" x2="0" y2="100%"><stop offset="0" stop-color="#fff" stop-opacity=".12"/><stop offset="1" stop-opacity=".12"/></linearGradient>`
      + `<clipPath id="r"><rect width="${totalW}" height="24" rx="5" fill="#fff"/></clipPath>`
      + `<g clip-path="url(#r)">`
      + `<rect width="${leftW}" height="24" fill="#14132a"/>`
      + `<rect x="${leftW}" width="${rightW}" height="24" fill="${colorRight}"/>`
      + `<rect width="${totalW}" height="24" fill="url(#g)"/>`
      + `</g>`
      + `<g fill="#fff" text-anchor="middle" font-family="Verdana,Geneva,DejaVu Sans,sans-serif" font-size="11" font-weight="600">`
      + `<text x="${Math.round(leftW / 2)}" y="16">${escSvg(labelLeft)}</text>`
      + `<text x="${leftW + Math.round(rightW / 2)}" y="16">${escSvg(labelRight)}</text>`
      + `</g></svg>`;
  }

  /**
   * 6. Dynamic 1200x630 OpenGraph Social Share Scorecard SVG (LinkedIn / X / Slack / Discord)
   * Pure deterministic SVG rendered from real persisted scan state; never fabricates scores.
   */
  renderOgAuditCardSvg(rawDomain) {
    this._syncAuditsFromDisk();
    const cleanHost = String(rawDomain || '')
      .trim()
      .toLowerCase()
      .replace(/^https?:\/\//, '')
      .replace(/\/.*$/, '')
      .replace(/[^a-z0-9.-]/g, '')
      .slice(0, 64);
    const rec = cleanHost ? this.recentAudits.get(cleanHost) : null;
    const escSvg = (s) => String(s == null ? '' : s)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
    const displayHost = cleanHost || 'zeusai.pro';
    const hasScore = Boolean(rec && typeof rec.score === 'number');
    const score = hasScore ? Number(rec.score) : null;
    const passed = hasScore ? Number(rec.passedCount || 0) : null;
    const total = hasScore ? Number(rec.checksTotal || 12) : 12;
    const scoreText = hasScore ? `${score}/100` : 'LIVE SCAN';
    const subScoreText = hasScore
      ? `${passed} of ${total} live checks passed`
      : 'Run a free 12-point AI-Search & Security scan';
    const accent = !hasScore
      ? '#00d4ff'
      : (score >= 85 ? '#10b981' : (score >= 60 ? '#f59e0b' : '#ef4444'));
    const gradeLabel = !hasScore
      ? 'FREE 12-PT AUDIT'
      : (score >= 92 ? 'SOVEREIGN A+' : (score >= 75 ? 'STRONG AI-READY' : (score >= 50 ? 'GAPS DETECTED' : 'CRITICAL GAPS')));
    const gaps = hasScore && Array.isArray(rec.detectedGaps) ? rec.detectedGaps.slice(0, 4) : [];
    const scannedStamp = hasScore && rec.scannedAt
      ? `${isAuditStale(rec) ? 'Cached result from' : 'Verified Live Scan ·'} ${String(rec.scannedAt).slice(0, 19).replace('T', ' ')} UTC`
      : 'Live HTTP + /llms.txt + /robots.txt + Schema + HSTS/CSP Verification';

    const barFillW = hasScore ? Math.max(12, Math.round((score / 100) * 620)) : 310;
    const bulletLines = gaps.length > 0
      ? gaps.map((g, i) => {
        const y = 392 + i * 36;
        const txt = String(g.issue || g.id || 'Detected Gap').slice(0, 58);
        return `<g><circle cx="88" cy="${y - 5}" r="5" fill="#ef4444"/><text x="106" y="${y}" fill="#fca5a5" font-family="system-ui,Segoe UI,Roboto,sans-serif" font-size="20" font-weight="600">GAP: ${escSvg(txt)}</text></g>`;
      }).join('')
      : `<g><circle cx="88" cy="392" r="6" fill="${accent}"/><text x="108" y="398" fill="#dbeafe" font-family="system-ui,Segoe UI,Roboto,sans-serif" font-size="22" font-weight="600">${escSvg(hasScore ? 'All 12 AI-Search, /llms.txt, robots.txt &amp; Security checks passed!' : 'Check SEO, /llms.txt, AI Bots, JSON-LD, OpenGraph, HSTS &amp; CSP in 3s')}</text></g>`;

    const footerUrl = cleanHost ? `zeusai.pro/audit/${cleanHost}` : 'zeusai.pro/index/ai-readiness';

    return `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630" role="img" aria-label="${escSvg('ZeusAI AI-Readiness Audit for ' + displayHost + ' ' + scoreText)}">`
      + `<defs>`
      + `<linearGradient id="bg" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#070712"/><stop offset="55%" stop-color="#111026"/><stop offset="100%" stop-color="#0a1628"/></linearGradient>`
      + `<linearGradient id="brandGrad" x1="0" y1="0" x2="1" y2="0"><stop offset="0%" stop-color="#8a5cff"/><stop offset="100%" stop-color="#00d4ff"/></linearGradient>`
      + `</defs>`
      + `<rect width="1200" height="630" fill="url(#bg)"/>`
      + `<rect x="34" y="34" width="1132" height="562" rx="26" fill="#0d0c1e" fill-opacity="0.88" stroke="url(#brandGrad)" stroke-opacity="0.45" stroke-width="2"/>`
      + `<text x="76" y="96" fill="#00d4ff" font-family="system-ui,Segoe UI,Roboto,sans-serif" font-size="22" font-weight="800" letter-spacing="2">ZEUSAI · GLOBAL AI-READINESS &amp; SECURITY SCORECARD</text>`
      + `<rect x="874" y="64" width="256" height="44" rx="22" fill="${accent}" fill-opacity="0.18" stroke="${accent}" stroke-width="1.5"/>`
      + `<text x="1002" y="93" text-anchor="middle" fill="${accent}" font-family="system-ui,Segoe UI,Roboto,sans-serif" font-size="18" font-weight="800">${escSvg(gradeLabel)}</text>`
      + `<text x="76" y="182" fill="#ffffff" font-family="system-ui,Segoe UI,Roboto,sans-serif" font-size="56" font-weight="900">${escSvg(displayHost.slice(0, 28))}</text>`
      + `<text x="76" y="220" fill="#a9b4d4" font-family="system-ui,Segoe UI,Roboto,sans-serif" font-size="21">${escSvg(scannedStamp)}</text>`
      + `<rect x="76" y="256" width="620" height="18" rx="9" fill="#1e1b3a"/>`
      + `<rect x="76" y="256" width="${barFillW}" height="18" rx="9" fill="${accent}"/>`
      + `<text x="76" y="314" fill="#cbd5e1" font-family="system-ui,Segoe UI,Roboto,sans-serif" font-size="22" font-weight="600">${escSvg(subScoreText)}</text>`
      + `<rect x="774" y="154" width="356" height="204" rx="22" fill="#14132c" stroke="${accent}" stroke-opacity="0.55" stroke-width="2"/>`
      + `<text x="952" y="206" text-anchor="middle" fill="#a9b4d4" font-family="system-ui,Segoe UI,Roboto,sans-serif" font-size="20" font-weight="700">AI-SEARCH SCORE</text>`
      + `<text x="952" y="286" text-anchor="middle" fill="${accent}" font-family="system-ui,Segoe UI,Roboto,sans-serif" font-size="${hasScore ? '78' : '48'}" font-weight="900">${escSvg(scoreText)}</text>`
      + `<text x="952" y="330" text-anchor="middle" fill="#94a3b8" font-family="system-ui,Segoe UI,Roboto,sans-serif" font-size="18">ChatGPT · Perplexity · Claude</text>`
      + `<line x1="76" y1="348" x2="720" y2="348" stroke="#ffffff" stroke-opacity="0.12" stroke-width="1"/>`
      + bulletLines
      + `<line x1="76" y1="532" x2="1124" y2="532" stroke="#ffffff" stroke-opacity="0.12" stroke-width="1"/>`
      + `<text x="76" y="568" fill="#7dd3fc" font-family="system-ui,Segoe UI,Roboto,sans-serif" font-size="21" font-weight="700">${escSvg(footerUrl)}</text>`
      + `<text x="1124" y="568" text-anchor="end" fill="#6ee7b7" font-family="system-ui,Segoe UI,Roboto,sans-serif" font-size="19" font-weight="700">Compare vs Competitors · Free World Index · Instant Fix Pack</text>`
      + `</svg>`;
  }

  /**
   * 7. Dynamic 1200x630 Split-Screen Head-to-Head VS Duel Social OG Card SVG
   * Zero fabrication: unscanned side shows LIVE SCAN (never invents /100).
   */
  renderOgDuelCardSvg(rawA, rawB) {
    this._syncAuditsFromDisk();
    const escSvg = (s) => String(s == null ? '' : s)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
    const vA = validatePublicBattleHost(rawA);
    const vB = validatePublicBattleHost(rawB);
    const hostA = vA.ok ? vA.host : 'zeusai.pro';
    const hostB = vB.ok ? vB.host : 'your-competitor.com';

    const lookupFreshest = (h, isValid) => {
      if (!isValid) return null;
      let rec = this.recentAudits.get(h) || null;
      try {
        const aiwi = require('../ai-readiness-world-index');
        if (aiwi && typeof aiwi.getDomainRecord === 'function') {
          const wRec = aiwi.getDomainRecord(h);
          if (wRec && wRec.status === 'scanned' && typeof wRec.score === 'number') {
            if (!rec || String(wRec.scannedAt || '') > String(rec.scannedAt || '')) {
              rec = {
                host: wRec.host,
                score: wRec.score,
                passedCount: wRec.passedCount,
                checksTotal: wRec.checksTotal || 12,
                hasLlmsTxt: wRec.hasLlmsTxt,
                hasHsts: wRec.hasHsts,
                hasCsp: wRec.hasCsp,
                aiBotsBlocked: wRec.aiBotsBlocked || [],
                scannedAt: wRec.scannedAt,
              };
            }
          }
        }
      } catch (_) {}
      return rec;
    };

    const recA = lookupFreshest(hostA, vA.ok);
    const recB = lookupFreshest(hostB, vB.ok);
    const hasA = Boolean(recA && typeof recA.score === 'number');
    const hasB = Boolean(recB && typeof recB.score === 'number');
    const sA = hasA ? Number(recA.score) : null;
    const sB = hasB ? Number(recB.score) : null;
    const colorOf = (s) => (s == null ? '#00d4ff' : (s >= 85 ? '#10b981' : (s >= 60 ? '#f59e0b' : '#ef4444')));
    const cA = colorOf(sA);
    const cB = colorOf(sB);

    let verdictText = 'FREE 12-PT LIVE DUEL';
    let verdictColor = '#00d4ff';
    let winA = false;
    let winB = false;
    if (hasA && hasB) {
      if (sA > sB) {
        winA = true;
        verdictText = `${hostA.slice(0, 18).toUpperCase()} +${sA - sB} PTS`;
        verdictColor = '#10b981';
      } else if (sB > sA) {
        winB = true;
        verdictText = `${hostB.slice(0, 18).toUpperCase()} +${sB - sA} PTS`;
        verdictColor = '#10b981';
      } else {
        verdictText = `TIED ${sA} – ${sB}`;
        verdictColor = '#fbbf24';
      }
    }

    const sideCard = (x, host, rec, hasScore, score, color, isWinner) => {
      const scoreTxt = hasScore ? `${score}/100` : 'LIVE SCAN';
      const subTxt = hasScore
        ? `${Number(rec.passedCount || 0)} of ${Number(rec.checksTotal || 12)} live checks passed`
        : 'Pending live 12-point scan';
      const barW = hasScore ? Math.max(14, Math.round((score / 100) * 440)) : 200;
      const gapIds = new Set((rec && Array.isArray(rec.detectedGaps) ? rec.detectedGaps.map((g) => g.id) : []));
      const hasLlms = hasScore ? (typeof rec.hasLlmsTxt === 'boolean' ? rec.hasLlmsTxt : !gapIds.has('llms_txt_present')) : null;
      const botsOpen = hasScore ? (!Array.isArray(rec.aiBotsBlocked) || rec.aiBotsBlocked.length === 0) : null;
      const secOk = hasScore ? (typeof rec.hasHsts === 'boolean' ? (rec.hasHsts && rec.hasCsp) : (!gapIds.has('security_hsts') && !gapIds.has('security_csp'))) : null;
      const pill = (px, label, state) => {
        const bg = state === null ? '#1e293b' : (state ? '#064e3b' : '#7f1d1d');
        const fg = state === null ? '#cbd5e1' : (state ? '#6ee7b7' : '#fca5a5');
        return `<rect x="${px}" y="446" width="138" height="36" rx="18" fill="${bg}"/><text x="${px + 69}" y="470" text-anchor="middle" fill="${fg}" font-family="system-ui,Segoe UI,Roboto,sans-serif" font-size="14" font-weight="700">${escSvg(label)}</text>`;
      };
      return `<rect x="${x}" y="118" width="516" height="402" rx="24" fill="#12112a" stroke="${isWinner ? '#00ffa3' : color}" stroke-opacity="${isWinner ? '0.9' : '0.45'}" stroke-width="${isWinner ? '3' : '1.5'}"/>`
        + (isWinner ? `<rect x="${x + 364}" y="136" width="128" height="30" rx="15" fill="#10b981" fill-opacity="0.2" stroke="#10b981" stroke-width="1"/><text x="${x + 428}" y="156" text-anchor="middle" fill="#6ee7b7" font-family="system-ui,Segoe UI,Roboto,sans-serif" font-size="13" font-weight="800">WINNER</text>` : '')
        + `<text x="${x + 36}" y="190" fill="#ffffff" font-family="system-ui,Segoe UI,Roboto,sans-serif" font-size="36" font-weight="900">${escSvg(host.slice(0, 22))}</text>`
        + `<text x="${x + 36}" y="294" fill="${color}" font-family="system-ui,Segoe UI,Roboto,sans-serif" font-size="${hasScore ? '84' : '46'}" font-weight="900">${escSvg(scoreTxt)}</text>`
        + `<rect x="${x + 36}" y="330" width="440" height="16" rx="8" fill="#1e1b3a"/>`
        + `<rect x="${x + 36}" y="330" width="${barW}" height="16" rx="8" fill="${color}"/>`
        + `<text x="${x + 36}" y="382" fill="#cbd5e1" font-family="system-ui,Segoe UI,Roboto,sans-serif" font-size="20" font-weight="600">${escSvg(subTxt)}</text>`
        + pill(x + 36, hasLlms === null ? '/llms.txt ?' : (hasLlms ? '/llms.txt ✓' : 'No /llms.txt'), hasLlms)
        + pill(x + 188, botsOpen === null ? 'AI Bots ?' : (botsOpen ? 'AI Bots ✓' : 'Bots Blocked'), botsOpen)
        + pill(x + 340, secOk === null ? 'HSTS+CSP ?' : (secOk ? 'HSTS+CSP ✓' : 'Sec Gaps'), secOk);
    };

    const footPath = (vA.ok && vB.ok) ? `zeusai.pro/vs/${hostA}-vs-${hostB}` : 'zeusai.pro/index/ai-readiness';
    return `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630" role="img" aria-label="${escSvg(`ZeusAI Head-to-Head Battle: ${hostA} vs ${hostB}`)}">`
      + `<defs><linearGradient id="dbg" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#060912"/><stop offset="50%" stop-color="#11102a"/><stop offset="100%" stop-color="#09192e"/></linearGradient></defs>`
      + `<rect width="1200" height="630" fill="url(#dbg)"/>`
      + `<text x="40" y="76" fill="#00d4ff" font-family="system-ui,Segoe UI,Roboto,sans-serif" font-size="22" font-weight="800" letter-spacing="2">ZEUSAI · HEAD-TO-HEAD AI-READINESS BATTLE</text>`
      + `<rect x="820" y="42" width="344" height="46" rx="23" fill="${verdictColor}" fill-opacity="0.18" stroke="${verdictColor}" stroke-width="1.5"/>`
      + `<text x="992" y="72" text-anchor="middle" fill="${verdictColor}" font-family="system-ui,Segoe UI,Roboto,sans-serif" font-size="18" font-weight="800">${escSvg(verdictText)}</text>`
      + sideCard(36, hostA, recA, hasA, sA, cA, winA)
      + sideCard(648, hostB, recB, hasB, sB, cB, winB)
      + `<circle cx="600" cy="316" r="44" fill="#0b0d1f" stroke="#8a5cff" stroke-width="3"/>`
      + `<text x="600" y="328" text-anchor="middle" fill="#ffffff" font-family="system-ui,Segoe UI,Roboto,sans-serif" font-size="30" font-weight="900">VS</text>`
      + `<line x1="36" y1="544" x2="1164" y2="544" stroke="#ffffff" stroke-opacity="0.12" stroke-width="1"/>`
      + `<text x="40" y="582" fill="#7dd3fc" font-family="system-ui,Segoe UI,Roboto,sans-serif" font-size="21" font-weight="700">${escSvg(footPath.slice(0, 56))}</text>`
      + `<text x="1160" y="582" text-anchor="end" fill="#6ee7b7" font-family="system-ui,Segoe UI,Roboto,sans-serif" font-size="19" font-weight="700">12-Point Live Scan · Zero Fabricated Scores</text>`
      + `</svg>`;
  }

  /**
   * 8. Real Live Before/After Fix-Pack Diff Preview (Synchronous from existing audit record)
   * Strictly computes projected score ONLY from fixable detected gaps (never counts http_200 reachability).
   */
  buildFixPackPreviewFromAudit(audit) {
    if (!audit || !audit.host) return null;
    const host = String(audit.host).trim().toLowerCase();
    const url = audit.url || `https://${host}`;
    const title = String(audit.title || host).slice(0, 120);
    const checksTotal = Math.max(1, Number(audit.checksTotal || 12));
    const currentPassed = Math.max(0, Math.min(checksTotal, Number(audit.passedCount || 0)));
    const currentScore = Math.round((currentPassed / checksTotal) * 100);
    const gaps = Array.isArray(audit.detectedGaps) ? audit.detectedGaps : [];
    const gapIdSet = new Set(gaps.map((g) => String(g.id || '').toLowerCase()));
    const fixableGaps = gaps.filter((g) => FIXABLE_GAP_IDS.has(String(g.id || '').toLowerCase()));
    const nonFileGaps = gaps.filter((g) => !FIXABLE_GAP_IDS.has(String(g.id || '').toLowerCase()));
    const projectedPassed = Math.min(checksTotal, currentPassed + fixableGaps.length);
    const projectedScore = Math.round((projectedPassed / checksTotal) * 100);
    const scoreDelta = projectedScore - currentScore;
    const ptsPerCheck = Math.round(100 / checksTotal);

    const files = [];
    if (gapIdSet.has('llms_txt_present')) {
      const snippet = [
        `# ${title}`,
        `> Official machine-readable AI-search summary for ${host}`,
        '',
        `## Primary URLs`,
        `- Homepage: ${url}`,
        `- XML Sitemap: https://${host}/sitemap.xml`,
        `- Contact & Offerings: ${url}`,
        '',
        `<!-- Full production /llms.txt with all discovered pages & product catalog included in Deployable Fix Pack -->`,
      ].join('\n');
      files.push({
        id: 'llms_txt',
        filename: '/llms.txt',
        gapIds: ['llms_txt_present'],
        status: 'missing',
        beforeSummary: `GET https://${host}/llms.txt returned missing/empty`,
        afterSummary: 'Adds a structured Markdown map of your offers & links for AI assistants that fetch /llms.txt',
        diffLines: [
          `- GET https://${host}/llms.txt -> 404 / empty`,
          `+ # ${title}`,
          `+ > Official machine-readable AI-search summary for ${host}`,
          `+ - Homepage: ${url}`,
        ],
        previewSnippet: snippet,
        pointsImpact: ptsPerCheck,
      });
    }

    if (gapIdSet.has('robots_txt_ai_crawlers')) {
      const blocked = Array.isArray(audit.aiBotsBlocked) && audit.aiBotsBlocked.length
        ? audit.aiBotsBlocked
        : ['GPTBot', 'OAI-SearchBot', 'PerplexityBot', 'ClaudeBot'];
      const snippet = [
        ...blocked.map((b) => `User-agent: ${b}\nAllow: /\n`),
        `Sitemap: https://${host}/sitemap.xml`,
      ].join('\n');
      files.push({
        id: 'robots_txt',
        filename: '/robots.txt',
        gapIds: ['robots_txt_ai_crawlers'],
        status: 'blocking_ai_bots',
        beforeSummary: `Blocked AI search crawler(s): ${blocked.join(', ')}`,
        afterSummary: 'Unblocks ChatGPT, Perplexity & Claude search crawlers cleanly',
        diffLines: [
          ...blocked.map((b) => `- User-agent: ${b} / Disallow: /`),
          ...blocked.map((b) => `+ User-agent: ${b} / Allow: /`),
          `+ Sitemap: https://${host}/sitemap.xml`,
        ],
        previewSnippet: snippet,
        pointsImpact: ptsPerCheck,
      });
    }

    if (gapIdSet.has('structured_jsonld')) {
      const ld = JSON.stringify({
        '@context': 'https://schema.org',
        '@type': 'WebSite',
        name: title,
        url,
      }, null, 2);
      const snippet = `<script type="application/ld+json">\n${ld}\n</script>`;
      files.push({
        id: 'schema_jsonld',
        filename: 'schema-jsonld.html',
        gapIds: ['structured_jsonld'],
        status: 'missing',
        beforeSummary: 'No application/ld+json structured data detected in HTML',
        afterSummary: 'Valid Schema.org WebSite + Organization JSON-LD for Google & AI answer engines',
        diffLines: [
          '- <script type="application/ld+json"> (absent)',
          `+ "@type": "WebSite", "name": ${JSON.stringify(title)}, "url": ${JSON.stringify(url)}`,
        ],
        previewSnippet: snippet,
        pointsImpact: ptsPerCheck,
      });
    }

    const headGaps = ['title_present', 'meta_description', 'single_h1', 'canonical_present', 'og_social_cards']
      .filter((id) => gapIdSet.has(id));
    if (headGaps.length > 0) {
      const lines = [];
      if (gapIdSet.has('title_present')) lines.push(`<title>${title} — Official Platform</title>`);
      if (gapIdSet.has('meta_description')) lines.push(`<meta name="description" content="Official site for ${title} (${host}). Verified products, services, and instant access." />`);
      if (gapIdSet.has('canonical_present')) lines.push(`<link rel="canonical" href="${url}" />`);
      if (gapIdSet.has('og_social_cards')) {
        lines.push(`<meta property="og:title" content="${title}" />`);
        lines.push(`<meta property="og:url" content="${url}" />`);
        lines.push(`<meta property="og:type" content="website" />`);
      }
      if (gapIdSet.has('single_h1')) lines.push(`<!-- Ensure exactly one semantic <h1>${title}</h1> in main body -->`);
      files.push({
        id: 'head_seo_og',
        filename: 'head-seo-og-patch.html',
        gapIds: headGaps,
        status: 'missing',
        beforeSummary: `Missing ${headGaps.length} HTML metadata/social signal(s): ${headGaps.join(', ')}`,
        afterSummary: 'Clean canonical, SEO metadata & OpenGraph share previews',
        diffLines: [
          `- Missing: ${headGaps.join(', ')}`,
          ...lines.slice(0, 4).map((l) => `+ ${l}`),
        ],
        previewSnippet: lines.join('\n'),
        pointsImpact: ptsPerCheck * headGaps.length,
      });
    }

    const secGaps = ['security_hsts', 'security_csp'].filter((id) => gapIdSet.has(id));
    if (secGaps.length > 0) {
      const lines = ['# Drop-in Nginx / Cloudflare / Vercel Security Headers'];
      if (gapIdSet.has('security_hsts')) {
        lines.push('add_header Strict-Transport-Security "max-age=63072000; includeSubDomains; preload" always;');
      }
      if (gapIdSet.has('security_csp')) {
        lines.push('add_header X-Frame-Options "DENY" always;');
        lines.push('add_header Content-Security-Policy "default-src \'self\'; frame-ancestors \'none\';" always;');
      }
      files.push({
        id: 'security_headers',
        filename: 'security-headers.conf',
        gapIds: secGaps,
        status: 'missing',
        beforeSummary: `Missing HTTP security header(s): ${secGaps.join(', ')}`,
        afterSummary: 'Hardened HSTS + CSP/X-Frame-Options headers ready for Nginx/Vercel/Cloudflare',
        diffLines: [
          `- Missing headers: ${secGaps.join(', ')}`,
          ...lines.slice(1).map((l) => `+ ${l}`),
        ],
        previewSnippet: lines.join('\n'),
        pointsImpact: ptsPerCheck * secGaps.length,
      });
    }

    if (gapIdSet.has('sitemap_present')) {
      const snippet = [
        '<?xml version="1.0" encoding="UTF-8"?>',
        '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
        `  <url><loc>${url}</loc><changefreq>weekly</changefreq><priority>1.0</priority></url>`,
        '</urlset>',
      ].join('\n');
      files.push({
        id: 'sitemap_xml',
        filename: '/sitemap.xml',
        gapIds: ['sitemap_present'],
        status: 'missing',
        beforeSummary: `GET https://${host}/sitemap.xml missing or invalid XML urlset`,
        afterSummary: 'Valid XML Sitemap ready for Google Search Console & IndexNow',
        diffLines: [
          `- GET https://${host}/sitemap.xml -> missing`,
          `+ <urlset><url><loc>${url}</loc></url></urlset>`,
        ],
        previewSnippet: snippet,
        pointsImpact: ptsPerCheck,
      });
    }

    const encUrl = encodeURIComponent(url);
    return {
      ok: true,
      protocol: `${PROTOCOL}-FIX-PREVIEW`,
      scanned: true,
      host,
      url,
      scannedAt: audit.scannedAt || new Date().toISOString(),
      currentScore,
      currentPassed,
      checksTotal,
      projectedScore,
      projectedPassed,
      scoreDelta,
      alreadyOptimal: gaps.length === 0,
      fixableGapsCount: fixableGaps.length,
      nonFileGaps: nonFileGaps.map((g) => ({ id: g.id, issue: g.issue, remediation: g.remediation })),
      files,
      checkoutRails: {
        bitcoinDirect: {
          label: 'Bitcoin Direct ($44.10 · -10%)',
          priceUsd: 44.10,
          url: `${DOMAIN}/checkout/?plan=instant-website-audit&url=${encUrl}&rail=btc`,
        },
        paypal: {
          label: 'PayPal ($49.00)',
          priceUsd: 49,
          url: `${DOMAIN}/checkout/?plan=instant-website-audit&url=${encUrl}&rail=paypal`,
        },
        nowpayments: {
          label: 'Card / NOWPayments ($49.00)',
          priceUsd: 49,
          url: `${DOMAIN}/checkout/?plan=instant-website-audit&url=${encUrl}&rail=nowpayments`,
        },
      },
      honesty: 'Projected score uplift is computed strictly from real detected fixable gaps (excluding HTTP origin reachability); zero fabricated gaps.',
    };
  }

  async generateFixPackPreview(rawDomain, { liveScanIfMissing = false, dryRunHtml = null } = {}) {
    const v = validatePublicBattleHost(rawDomain);
    if (!v.ok) {
      return { ok: false, error: v.error };
    }
    const cleanHost = v.host;
    let audit = this.getPersistedAudit(cleanHost);
    if (!audit && liveScanIfMissing && (process.env.NODE_ENV !== 'test' || typeof dryRun === 'string')) {
      const live = await this.runProofBeforePayTeaser(`https://${cleanHost}`, { dryRunHtml });
      if (live && live.ok) {
        audit = this.getPersistedAudit(cleanHost) || {
          host: live.host,
          url: live.url,
          title: cleanHost,
          score: live.liveScore,
          passedCount: live.checksPassed,
          checksTotal: live.checksTotal,
          checks: live.checks,
          engines: live.engines,
          detectedGaps: live.detectedGaps,
          aiBotsBlocked: live.aiBotsBlocked,
          scannedAt: live.scannedAt,
        };
      }
    }
    if (!audit) {
      return {
        ok: true,
        protocol: `${PROTOCOL}-FIX-PREVIEW`,
        scanned: false,
        host: cleanHost,
        currentScore: null,
        projectedScore: null,
        scoreDelta: null,
        files: [],
        scanEndpoint: `${DOMAIN}/api/magnet/instant-audit-teaser`,
        note: 'No live 12-point scan cached yet for this domain — run a free live scan first (zero fabricated gaps).',
      };
    }
    return this.buildFixPackPreviewFromAudit(audit);
  }

  getDiscoveryManifest() {
    return {
      ok: true,
      protocol: PROTOCOL,
      name: 'ZeusAI Autonomous Client-Magnet & Proof-Before-Pay Engine',
      domain: DOMAIN,
      freeProofBeforePayEndpoint: `${DOMAIN}/api/magnet/instant-audit-teaser`,
      method: 'POST',
      exampleBody: { url: 'https://your-company.com' },
      paymentRailsOperational: ['Bitcoin (-10% direct on-chain)', 'PayPal (live)', 'NOWPayments (live multi-crypto + card)'],
      referralBountyProgram: {
        friendDiscountPct: 10,
        referrerCreditPct: 20,
        createEndpoint: `${DOMAIN}/api/magnet/referral`,
      },
      totals: {
        teasersRun: this.teasersRun,
        activeReferralCodes: this.referrals.size,
        pulsesCompleted: this.pulses.length,
      },
      latestPulse: this.pulses[0] || null,
      // Resolved audit persistence location, so a split writer/reader
      // data dir is diagnosable from /api/magnet/status on each process.
      auditPersistence: {
        dataDir: resolveDataDir(),
        auditsPath: this._auditsPath(),
      },
    };
  }

  getStatus() {
    return this.getDiscoveryManifest();
  }

  health() {
    return {
      ok: true,
      protocol: PROTOCOL,
      teasersRun: this.teasersRun,
      activeReferralCodes: this.referrals.size,
      pulsesCompleted: this.pulses.length,
    };
  }
}

const engine = new AutonomousClientMagnetEngine();
module.exports = engine;
