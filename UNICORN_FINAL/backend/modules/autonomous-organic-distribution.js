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

function catalogCount() {
  try {
    const shelf = require('../../src/commerce/public-shelf').publicShelf();
    return Array.isArray(shelf) && shelf.length ? shelf.length : null;
  } catch (_) { return null; }
}

const PROTOCOL = 'AODE/1.0';
const PUBLIC_BASE = String(process.env.PUBLIC_APP_URL || process.env.APP_BASE_URL || 'https://zeusai.pro').replace(/\/+$/, '');

const INDEXNOW_ENGINES = [
  { id: 'indexnow-global', url: 'https://api.indexnow.org/indexnow' },
  { id: 'bing-chatgpt', url: 'https://www.bing.com/indexnow' },
  { id: 'yandex', url: 'https://yandex.com/indexnow' },
  { id: 'seznam', url: 'https://search.seznam.cz/indexnow' },
  { id: 'naver', url: 'https://searchadvisor.naver.com/indexnow' },
];

const state = {
  lastPushAt: null,
  lastPushOk: null,
  lastPushStatus: null,
  lastPushUrlCount: 0,
  lastError: null,
  totalPushes: 0,
  successfulPushes: 0,
  engines: {},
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
  return crypto.createHash('sha256').update('zeusai-indexnow-v2:' + host).digest('hex').slice(0, 32);
}

function collectDistributionUrls() {
  const urls = new Set([
    `${PUBLIC_BASE}/`,
    `${PUBLIC_BASE}/flagship`,
    `${PUBLIC_BASE}/research/state-of-ai-search`,
    `${PUBLIC_BASE}/hall-of-fame`,
    `${PUBLIC_BASE}/badges`,
    `${PUBLIC_BASE}/research/feed.xml`,
    `${PUBLIC_BASE}/research/feed.json`,
    `${PUBLIC_BASE}/index/category/ai`,
    `${PUBLIC_BASE}/index/category/devtools`,
    `${PUBLIC_BASE}/index/category/saas`,
    `${PUBLIC_BASE}/index/category/crypto`,
    `${PUBLIC_BASE}/index/category/commerce`,
    `${PUBLIC_BASE}/index/category/enterprise`,
    `${PUBLIC_BASE}/index/category/media`,
    `${PUBLIC_BASE}/index/category/community`,
    `${PUBLIC_BASE}/index/ai-readiness`,
    `${PUBLIC_BASE}/feed/ai-readiness.xml`,
    `${PUBLIC_BASE}/api/aiwi/movers`,
    `${PUBLIC_BASE}/install/mcp`,
    `${PUBLIC_BASE}/install/github-action`,
    `${PUBLIC_BASE}/pricing`,
    `${PUBLIC_BASE}/services`,
    `${PUBLIC_BASE}/academy`,
    `${PUBLIC_BASE}/marketplace/unicorn`,
    `${PUBLIC_BASE}/verticals`,
    `${PUBLIC_BASE}/tools/llms-txt-generator`,
    `${PUBLIC_BASE}/tools/ai-readiness-audit`,
    `${PUBLIC_BASE}/tools/llms-txt-validator`,
    `${PUBLIC_BASE}/tools/robots-txt-checker`,
    `${PUBLIC_BASE}/tools/schema-jsonld-checker`,
    `${PUBLIC_BASE}/tools/llm-cost-calculator`,
    `${PUBLIC_BASE}/lang/es`,
    `${PUBLIC_BASE}/lang/de`,
    `${PUBLIC_BASE}/lang/fr`,
    `${PUBLIC_BASE}/lang/pt`,
    `${PUBLIC_BASE}/lang/ro`,
    `${PUBLIC_BASE}/lang/it`,
    `${PUBLIC_BASE}/lang/ja`,
    `${PUBLIC_BASE}/lang/ar`,
    `${PUBLIC_BASE}/sdk/`,
    `${PUBLIC_BASE}/feed.xml`,
    `${PUBLIC_BASE}/llms.txt`,
    `${PUBLIC_BASE}/llms-full.txt`,
    `${PUBLIC_BASE}/api/mcp`,
    `${PUBLIC_BASE}/.well-known/mcp/server-card.json`,
    `${PUBLIC_BASE}/.well-known/oauth-protected-resource`,
    `${PUBLIC_BASE}/.well-known/glama.json`,
    `${PUBLIC_BASE}/.well-known/smithery.json`,
    `${PUBLIC_BASE}/.well-known/agent.json`,
    `${PUBLIC_BASE}/api/organism/singularity-matrix`,
    `${PUBLIC_BASE}/api/distribution/feed.json`,
  ]);
  try {
    const seo = require('./programmatic-seo-engine');
    const verticals = typeof seo.listVerticals === 'function' ? seo.listVerticals() : [];
    for (const v of verticals) {
      if (v && v.id) urls.add(`${PUBLIC_BASE}/vertical/${encodeURIComponent(v.id)}`);
    }
  } catch (_) {}
  try {
    const aiwi = require('./ai-readiness-world-index');
    const pairs = typeof aiwi.getFeaturedBattlePairs === 'function' ? aiwi.getFeaturedBattlePairs({ limit: 24 }) : [];
    for (const p of pairs) {
      if (p && p.pair) urls.add(`${PUBLIC_BASE}/vs/${encodeURIComponent(p.pair)}`);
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
    const targets = opts.singleEngine ? [INDEXNOW_ENGINES[0]] : INDEXNOW_ENGINES;
    const results = await Promise.all(targets.map(async (eng) => {
      try {
        const res = await fetchFn(eng.url, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json; charset=utf-8',
            'User-Agent': 'ZeusAI-AODE/1.0 (+https://zeusai.pro)',
          },
          body: JSON.stringify(payload),
          signal: ctrl.signal,
        });
        const ok = res.status === 200 || res.status === 202;
        return { id: eng.id, ok, status: res.status, error: ok ? null : `http_${res.status}` };
      } catch (err) {
        return { id: eng.id, ok: false, status: null, error: String((err && err.message) || err).slice(0, 120) };
      }
    }));
    const engineMap = {};
    for (const r of results) engineMap[r.id] = { ok: r.ok, status: r.status, error: r.error };
    state.engines = engineMap;
    const primary = results[0] || { ok: false, status: null, error: 'no_engine' };
    const anyOk = results.some((r) => r.ok);
    state.lastPushOk = anyOk;
    state.lastPushStatus = primary.status;
    state.lastError = anyOk ? null : (primary.error || 'indexnow_failed');
    if (anyOk) state.successfulPushes += 1;
    return {
      ok: anyOk,
      protocol: PROTOCOL,
      status: primary.status,
      engines: engineMap,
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

function buildSmitheryManifest() {
  const n = catalogCount();
  const skuLabel = n ? `${n}-SKU` : 'Commerce';
  return {
    name: 'zeusai-sovereign-mcp',
    displayName: `ZeusAI Platform & ${skuLabel} Commerce MCP`,
    description: `27 live MCP tools for AI-Readiness Seismograph movers, Before/After Fix-Pack diff previews, Self-Evolving CEGO/2.0 growth bandit, Competitor AI Duels, live ${skuLabel} previews, synergy bundles (-15%/-25%), Ed25519 proofs, and multi-rail BTC (-10%) / PayPal / NOWPayments settlement.`,
    homepage: PUBLIC_BASE,
    flagshipUrl: `${PUBLIC_BASE}/flagship`,
    worldIndexUrl: `${PUBLIC_BASE}/index/ai-readiness`,
    installGuideUrl: `${PUBLIC_BASE}/install/mcp`,
    githubActionUrl: `${PUBLIC_BASE}/install/github-action`,
    mcpEndpoint: `${PUBLIC_BASE}/api/mcp`,
    transport: 'streamable-http',
    serverCard: `${PUBLIC_BASE}/.well-known/mcp/server-card.json`,
    oauthProtectedResource: `${PUBLIC_BASE}/.well-known/oauth-protected-resource`,
    a2aAgentCard: `${PUBLIC_BASE}/.well-known/agent.json`,
    catalogApi: `${PUBLIC_BASE}/api/v1/catalog`,
    categories: ['business', 'developer-tools', 'seo-audit', 'ai-agents', 'commerce'],
    auth: { requiredForDiscovery: false, paidExecutionProtocol: 'HTTP-402 / APEL-1.0' },
  };
}

function buildJsonFeed() {
  const n = catalogCount();
  const items = [
    {
      id: `${PUBLIC_BASE}/flagship`,
      url: `${PUBLIC_BASE}/flagship`,
      title: 'ZeusAI Top 3 Flagship AI Solutions — Live Audit, AI CFO+SDR Suite & MCP API',
      content_text: 'Start with our 3 highest-ROI autonomous solutions: live 12-point Proof-Before-Pay website audit ($49 / $44.10 BTC), AI CFO + AI SDR bundle (-15% + -10% BTC), and Ed25519 MCP Delivery API.',
      tags: ['flagship', 'ai-cfo', 'ai-sdr', 'mcp', 'audit'],
    },
    {
      id: `${PUBLIC_BASE}/marketplace/unicorn`,
      url: `${PUBLIC_BASE}/marketplace/unicorn`,
      title: `ZeusAI Unicorn Marketplace — ${n ? n + ' Live Services' : 'Live Services'} & Bundle Composer`,
      content_text: 'Compose custom multi-module AI bundles with -15% to -25% synergy savings plus -10% Bitcoin direct settlement, PayPal, or NOWPayments (Card + 300+ crypto).',
      tags: ['marketplace', 'unicorn', 'bundles', 'bitcoin'],
    },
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
      title: 'Free 12-Point Live AI-Search Scanner & Competitor AI-Readiness Duel',
      content_text: 'Instant live audit + head-to-head competitor duel for AI crawlers (GPTBot, PerplexityBot, ClaudeBot), CSP/security headers, structured data, embeddable SVG trust badges & fix packs.',
      tags: ['seo', 'aeo', 'security', 'audit', 'competitor-duel'],
    },
    {
      id: `${PUBLIC_BASE}/index/ai-readiness`,
      url: `${PUBLIC_BASE}/index/ai-readiness`,
      title: 'Global AI-Readiness World Index (AIWI/1.0) — Live 12-Point Website Rankings',
      content_text: 'Continuously scanned global benchmark ranking top tech leaders and community websites on ChatGPT, Perplexity & Claude AI-Search readiness (/llms.txt, AI bots, Schema JSON-LD, HSTS/CSP).',
      tags: ['world-index', 'ai-readiness', 'benchmark', 'llms-txt'],
    },
    {
      id: `${PUBLIC_BASE}/install/mcp`,
      url: `${PUBLIC_BASE}/install/mcp`,
      title: 'Install ZeusAI Remote MCP Server (24 Live Tools) & 1-Line Viral Partner Audit Widget',
      content_text: '1-click copy configs for Claude Desktop/Code, Cursor, ChatGPT, Windsurf, Node.js (@zeusai/sdk) & Python (zeusai) plus 1-line affiliate audit widget earning 10% BTC commissions.',
      tags: ['mcp', 'claude', 'cursor', 'chatgpt', 'embed-widget'],
    },
    {
      id: `${PUBLIC_BASE}/install/github-action`,
      url: `${PUBLIC_BASE}/install/github-action`,
      title: 'Zero-Key GitHub Action AI-Readiness CI Gate, README Badges & Trust Seals',
      content_text: 'Automate 12-point AI-Search & Security audits on every PR with zero API keys, plus Shadow-DOM Verified Trust Seal (/embed/zeus-seal.js) & World-Index Ticker (/embed/zeus-ticker.js).',
      tags: ['github-action', 'ci-cd', 'trust-seal', 'embed-widget'],
    },
    {
      id: `${PUBLIC_BASE}/feed/ai-readiness.xml`,
      url: `${PUBLIC_BASE}/feed/ai-readiness.xml`,
      title: 'ZeusAI AI-Readiness Seismograph RSS 2.0 Feed — Real-Time Score Regressions & Movers',
      content_text: 'Subscribe to live 12-point AI-Search score shifts, /llms.txt breaks, and AI crawler blocks across 64+ tracked world websites.',
      tags: ['rss', 'seismograph', 'ai-readiness', 'movers'],
    },
    {
      id: `${PUBLIC_BASE}/api/mcp`,
      url: `${PUBLIC_BASE}/api/mcp`,
      title: 'ZeusAI Sovereign MCP & A2A Server Endpoint (27 Live Tools)',
      content_text: 'Live Model Context Protocol JSON-RPC 2.0 server, Glama & Smithery discovery cards, x402/APEL pay-per-call execution & Singularity Matrix.',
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
        content_text: `Industry architecture pack focused on ${v.kpi}. Instant delivery via BTC (-10%), PayPal, or NOWPayments (Card & 300+ crypto).`,
        tags: ['enterprise', 'vertical', v.id],
      });
    }
  } catch (_) {}

  try {
    const aiwi = require('./ai-readiness-world-index');
    if (aiwi && typeof aiwi.buildMoversJsonFeedItems === 'function') {
      items.push(...aiwi.buildMoversJsonFeedItems({ limit: 10 }));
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
      smithery: `${PUBLIC_BASE}/.well-known/smithery.json`,
      llmsFull: `${PUBLIC_BASE}/llms-full.txt`,
      flagship: `${PUBLIC_BASE}/flagship`,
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
  buildSmitheryManifest,
  buildJsonFeed,
  getStatus,
};
