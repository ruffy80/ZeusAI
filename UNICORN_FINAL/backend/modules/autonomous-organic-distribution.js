'use strict';

/**
 * AODE/1.0 — Autonomous Organic Distribution & AI-Agent Discovery Engine
 *
 * Zero-key organic growth & AI-crawler indexing:
 *   1. Uses the exact deterministic IndexNow key already verified by src/index.js
 *      (sha256('zeusai-indexnow:' + host).slice(0, 32)) to push all high-value
 *      money, academy, tool, and 18 vertical URLs directly to IndexNow
 *      (Bing, DuckDuckGo, Yandex, ChatGPT Search index) with zero external API keys.
 *   2. Builds a live JSON Feed 1.1 (/api/distribution/feed.json) from the real
 *      catalog, Academy campuses, free tools, and 18 vertical pages.
 *   3. Tracks real push history honestly (no fabricated traffic or rankings).
 */

const crypto = require('crypto');

const PROTOCOL = 'AODE/1.0';
const PUBLIC_BASE = String(process.env.PUBLIC_APP_URL || process.env.APP_BASE_URL || 'https://zeusai.pro').replace(/\/+$/, '');

const state = {
  lastPushAt: null,
  lastPushOk: null,
  lastPushStatus: null,
  lastPushUrlCount: 0,
  lastError: null,
  totalPushes: 0,
  successfulPushes: 0,
};

function getHost() {
  try {
    return new URL(PUBLIC_BASE).hostname;
  } catch (_) {
    return 'zeusai.pro';
  }
}

function getIndexNowKey(hostOverride) {
  const host = String(hostOverride || getHost()).trim().toLowerCase();
  const explicit = String(process.env.INDEXNOW_KEY || '').trim();
  if (explicit && /^[0-9a-f]{16,64}$/i.test(explicit)) return explicit;
  return crypto.createHash('sha256').update('zeusai-indexnow:' + host).digest('hex').slice(0, 32);
}

function collectDistributionUrls() {
  const urls = new Set([
    `${PUBLIC_BASE}/`,
    `${PUBLIC_BASE}/pricing`,
    `${PUBLIC_BASE}/services`,
    `${PUBLIC_BASE}/academy`,
    `${PUBLIC_BASE}/marketplace/unicorn`,
    `${PUBLIC_BASE}/verticals`,
    `${PUBLIC_BASE}/tools/ai-readiness-audit`,
    `${PUBLIC_BASE}/sdk/`,
    `${PUBLIC_BASE}/feed.xml`,
    `${PUBLIC_BASE}/api/mcp`,
    `${PUBLIC_BASE}/.well-known/glama.json`,
    `${PUBLIC_BASE}/.well-known/agent.json`,
    `${PUBLIC_BASE}/api/organism/singularity-matrix`,
  ]);
  try {
    const seo = require('./programmatic-seo-engine');
    const verticals = typeof seo.listVerticals === 'function' ? seo.listVerticals() : [];
    for (const v of verticals) {
      if (v && v.id) urls.add(`${PUBLIC_BASE}/vertical/${encodeURIComponent(v.id)}`);
    }
  } catch (_) {}
  return Array.from(urls);
}

async function pushIndexNow(opts = {}) {
  const host = getHost();
  const key = getIndexNowKey(host);
  const urlList = collectDistributionUrls();
  const payload = {
    host,
    key,
    keyLocation: `${PUBLIC_BASE}/${key}.txt`,
    urlList,
  };

  if (opts.dryRun || process.env.NODE_ENV === 'test') {
    return {
      ok: true,
      dryRun: true,
      protocol: PROTOCOL,
      host,
      keyLocation: payload.keyLocation,
      urlCount: urlList.length,
    };
  }

  state.totalPushes += 1;
  state.lastPushAt = new Date().toISOString();
  state.lastPushUrlCount = urlList.length;

  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 10000);
  try {
    const fetchFn = typeof opts.fetchImpl === 'function' ? opts.fetchImpl : fetch;
    const res = await fetchFn('https://api.indexnow.org/indexnow', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json; charset=utf-8',
        'User-Agent': 'ZeusAI-AODE/1.0 (+https://zeusai.pro)',
      },
      body: JSON.stringify(payload),
      signal: ctrl.signal,
    });
    const ok = res.status === 200 || res.status === 202;
    state.lastPushOk = ok;
    state.lastPushStatus = res.status;
    state.lastError = ok ? null : `indexnow_http_${res.status}`;
    if (ok) state.successfulPushes += 1;
    return {
      ok,
      protocol: PROTOCOL,
      status: res.status,
      urlCount: urlList.length,
      keyLocation: payload.keyLocation,
    };
  } catch (err) {
    state.lastPushOk = false;
    state.lastPushStatus = null;
    state.lastError = String((err && err.message) || err).slice(0, 160);
    return { ok: false, protocol: PROTOCOL, error: state.lastError, urlCount: urlList.length };
  } finally {
    clearTimeout(timer);
  }
}

function buildJsonFeed() {
  const items = [
    {
      id: `${PUBLIC_BASE}/academy`,
      url: `${PUBLIC_BASE}/academy`,
      title: 'ZeusAI Verifiable Academy — 6 Campuses & Ed25519 Signed Playbooks',
      content_text: '6 complete campuses, 45 verifiable playbooks, 24/7 AI Mentor, Pre-Trade Thesis Notary & Proof-of-Execution Challenges.',
      tags: ['ai', 'crypto', 'academy', 'ed25519'],
    },
    {
      id: `${PUBLIC_BASE}/tools/ai-readiness-audit`,
      url: `${PUBLIC_BASE}/tools/ai-readiness-audit`,
      title: 'Free 12-Point Live AI-Search & Security Scanner',
      content_text: 'Instant live audit for AI crawlers (GPTBot, PerplexityBot, ClaudeBot), CSP/security headers, structured data & fix packs.',
      tags: ['seo', 'aeo', 'security', 'audit'],
    },
    {
      id: `${PUBLIC_BASE}/api/mcp`,
      url: `${PUBLIC_BASE}/api/mcp`,
      title: 'ZeusAI Sovereign MCP & A2A Server Endpoint',
      content_text: 'Live Model Context Protocol JSON-RPC 2.0 server, Glama discovery card, x402 pay-per-call execution & Singularity Matrix.',
      tags: ['mcp', 'a2a', 'x402', 'agents'],
    },
  ];

  try {
    const seo = require('./programmatic-seo-engine');
    const verticals = typeof seo.listVerticals === 'function' ? seo.listVerticals() : [];
    for (const v of verticals.slice(0, 18)) {
      items.push({
        id: `${PUBLIC_BASE}/vertical/${v.id}`,
        url: `${PUBLIC_BASE}/vertical/${v.id}`,
        title: `${v.title} ($${v.priceUsd} USD)`,
        content_text: `Industry architecture pack focused on ${v.kpi}. Instant delivery via BTC (-10%), PayPal, NOWPayments, or Card.`,
        tags: ['enterprise', 'vertical', v.id],
      });
    }
  } catch (_) {}

  return {
    version: 'https://jsonfeed.org/version/1.1',
    title: 'ZeusAI Autonomous Platform & Verifiable Academy',
    home_page_url: PUBLIC_BASE,
    feed_url: `${PUBLIC_BASE}/api/distribution/feed.json`,
    description: 'Live autonomous services, verifiable AI academy, free audit tools, and MCP/A2A agent economy endpoints.',
    items,
  };
}

function getStatus() {
  const host = getHost();
  const key = getIndexNowKey(host);
  return {
    ok: true,
    protocol: PROTOCOL,
    host,
    indexNowKeyUrl: `${PUBLIC_BASE}/${key}.txt`,
    feedUrls: {
      rss: `${PUBLIC_BASE}/feed.xml`,
      jsonFeed: `${PUBLIC_BASE}/api/distribution/feed.json`,
      mcp: `${PUBLIC_BASE}/api/mcp`,
      glama: `${PUBLIC_BASE}/.well-known/glama.json`,
      singularityMatrix: `${PUBLIC_BASE}/api/organism/singularity-matrix`,
    },
    urlCount: collectDistributionUrls().length,
    stats: Object.assign({}, state),
  };
}

module.exports = {
  PROTOCOL,
  getIndexNowKey,
  collectDistributionUrls,
  pushIndexNow,
  buildJsonFeed,
  getStatus,
};
