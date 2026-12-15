'use strict';

/**
 * USC/1.0 — Unicorn Sovereign Catalog Expansion & Autonomous Bundle Engine
 *
 * Exposes 10 standalone, 100% auto-fulfilled Unicorn SaaS/API products
 * (prefix `unicorn:`) + 8 modular Verifiable Academy standalone campuses &
 * team licenses (prefix `academy:`), plus a deterministic Multi-Module
 * Synergy Bundle Quoter (-15% for 2-3 items, -25% for 4+ items).
 */

const crypto = require('crypto');

const PROTOCOL = 'USC/1.0';
const PUBLIC_BASE = String(process.env.PUBLIC_APP_URL || process.env.APP_BASE_URL || 'https://zeusai.pro').replace(/\/+$/, '');

const UNICORN_PRODUCTS = [
  {
    id: 'unicorn:llms-express',
    title: 'Express /llms.txt + AI-Crawler robots.txt Starter Pack (Instant Deploy)',
    priceUsd: 9,
    tier: 'express',
    group: 'unicorn-growth',
    summary: 'Zero-friction starter files tailored to your website so ChatGPT Search, Perplexity, Claude, and Gemini index your core pages cleanly in 60 seconds.',
    deliverable: 'Tailored production /llms.txt + AI-crawler allow robots.txt + live verification guide + Ed25519 receipt',
    unicornModules: ['autonomous-client-magnet', 'seo-aeo-geo-singularity'],
  },
  {
    id: 'unicorn:ai-fix-pack',
    title: 'Instant AI-Readiness Drop-In Fix Pack (/llms.txt + robots.txt + Schema + Security Headers)',
    priceUsd: 19,
    tier: 'instant',
    group: 'unicorn-growth',
    summary: 'Complete production-ready 5-file remediation pack tailored to your scanned domain so ChatGPT, Perplexity, Claude, and Google cite your site accurately.',
    deliverable: 'Tailored /llms.txt + AI-crawler robots.txt + Organization/FAQ schema.jsonld + Nginx/Vercel/Cloudflare HSTS/CSP headers + GitHub Action quality gate + Ed25519 receipt',
    unicornModules: ['autonomous-client-magnet', 'seo-aeo-geo-singularity'],
  },
  {
    id: 'unicorn:agency-ai-pack',
    title: 'Agency 10-Domain White-Label AI-Readiness & Fix Pack (Client PDF Template + Batch Rollout)',
    priceUsd: 79,
    tier: 'agency',
    group: 'unicorn-growth',
    summary: 'White-label B2B toolkit for SEO/Web agencies: deploy tailored /llms.txt, AI-crawler robots.txt, JSON-LD, and HSTS/CSP across up to 10 client domains with zero-branding HTML/PDF executive client reports.',
    deliverable: '10-domain Node.js batch rollout CLI + Zero-branding White-Label Client Audit Report HTML/PDF template + Reusable GitHub Action CI workflow (ruffy80/zeusai-audit-action@v1) + Ed25519 commercial license receipt',
    unicornModules: ['autonomous-client-magnet', 'seo-aeo-geo-singularity', 'autonomous-service-provisioning'],
  },
  {
    id: 'unicorn:witness-notary-api',
    title: 'Ed25519 Cryptographic Witness & Proof-of-Execution API',
    priceUsd: 79,
    tier: 'api',
    group: 'unicorn-core',
    summary: 'Sign, timestamp, and publicly verify AI outputs, trades, and deliverables with offline-verifiable Ed25519 receipts.',
    deliverable: 'ASPE/1.0 API workspace + Ed25519 signing endpoint + public /witness/:id verification ledger',
    unicornModules: ['witness', 'autonomous-service-provisioning'],
  },
  {
    id: 'unicorn:ai-search-drift-shield',
    title: '24/7 AI-Search (ChatGPT/Perplexity/Claude) & Security Drift Monitor',
    priceUsd: 129,
    tier: 'pro',
    group: 'unicorn-growth',
    summary: 'Continuous 12-point live scanner monitoring your domain for AI-crawler readiness, CSP/TLS headers, and schema drift.',
    deliverable: 'ASPE/1.0 workspace + automated ARRE/1.0 drift watch + deployable fix pack',
    unicornModules: ['autonomous-client-magnet', 'autonomous-recurring-revenue-engine'],
  },
  {
    id: 'unicorn:multi-llm-council-api',
    title: 'Multi-LLM Council Consensus & Synthesis API',
    priceUsd: 199,
    tier: 'pro',
    group: 'unicorn-ai',
    summary: 'Route high-stakes prompts across multiple frontier models with deterministic failover and consensus synthesis.',
    deliverable: 'ASPE/1.0 API workspace + cascade router blueprint + Ed25519 execution receipts',
    unicornModules: ['neural-swarm-llm-cascade', 'autonomous-service-provisioning'],
  },
  {
    id: 'unicorn:mcp-a2a-enterprise-bridge',
    title: 'Enterprise MCP + Google A2A Agent Discovery Bridge',
    priceUsd: 349,
    tier: 'enterprise',
    group: 'unicorn-agent-economy',
    summary: 'Make your product discoverable and payable by autonomous AI agents via MCP JSON-RPC 2.0, A2A, Glama & x402.',
    deliverable: 'Complete MCP/A2A/x402 integration pack + ASPE/1.0 workspace + live verification',
    unicornModules: ['universal-mcp-a2a-mesh', 'autonomous-m2m-commerce-engine'],
  },
  {
    id: 'unicorn:runtime-immunity-shield',
    title: '24/7 Runtime Immunity (ASRI/1.0) & Auto-Heal Shield',
    priceUsd: 249,
    tier: 'enterprise',
    group: 'unicorn-sre',
    summary: 'Pre-emptive SRE immunity telemetry, payment-rail health probing, adaptive load shedding & zero-restart stabilization.',
    deliverable: 'ASRI/1.0 + SAL/1.0 runtime immunity pack + ASPE/1.0 monitoring workspace',
    unicornModules: ['autonomous-runtime-immunity', 'sovereign-autonomy-loop'],
  },
  {
    id: 'unicorn:abandoned-cart-recovery',
    title: 'Autonomous 2-Stage Checkout & BTC Treasury Recovery Engine',
    priceUsd: 149,
    tier: 'pro',
    group: 'unicorn-revenue',
    summary: 'Zero-duplicate 2-stage abandoned checkout recovery (15m + 24h) paired with automated on-chain BTC reconciliation.',
    deliverable: 'ACRE/1.0 + ATRO/1.0 recovery pack + ASPE/1.0 activation receipt',
    unicornModules: ['abandoned-checkout-recovery', 'autonomous-treasury-reconciler'],
  },
  {
    id: 'unicorn:gaes-ci-evolution-pack',
    title: 'Git-Gated Autonomous Self-Evolution (GAES/1.0) + Constitutional Firewall',
    priceUsd: 499,
    tier: 'enterprise',
    group: 'unicorn-autonomy',
    summary: 'Safe 24/7 autonomous CI-gated self-evolution with hardcoded immutable safety firewall & SHA-256 hash-chained receipts.',
    deliverable: 'GAES/1.0 engine + GitHub Actions workflow + Constitutional Firewall test suite',
    unicornModules: ['sovereign-autonomy-loop', 'autonomous-organism-orchestrator'],
  },
  {
    id: 'unicorn:zero-key-organic-distribution',
    title: 'Zero-Key IndexNow + JSON Feed + AI-Crawler Distribution Engine',
    priceUsd: 99,
    tier: 'starter',
    group: 'unicorn-growth',
    summary: 'Automated IndexNow instant indexing, JSON Feed 1.1 & RSS syndication, and AI-crawler optimization with zero API keys.',
    deliverable: 'AODE/1.0 distribution engine + SEO/AEO/GEO singularity templates',
    unicornModules: ['autonomous-organic-distribution', 'seo-aeo-geo-singularity'],
  },
  {
    id: 'unicorn:sovereign-multi-rail-commerce',
    title: 'Zero-Dependency Multi-Rail Checkout Stack (BTC · PayPal · NOWPayments Card & 300+ Crypto)',
    priceUsd: 599,
    tier: 'enterprise',
    group: 'unicorn-revenue',
    summary: 'Complete self-custody BTC (-10%) + PayPal + NOWPayments (Card & 300+ Crypto) & HMAC-SHA256 webhook commerce architecture.',
    deliverable: 'Full multi-rail commerce architecture pack + ASPE/1.0 workspace + Ed25519 receipt',
    unicornModules: ['cryptoBridge', 'autonomous-treasury-reconciler'],
  },
  {
    id: 'unicorn:mission-control-command',
    title: 'Real-Truth Executive Mission Control & Synaptic Bridge (MC/1.0 + USSB/1.0)',
    priceUsd: 179,
    tier: 'pro',
    group: 'unicorn-sre',
    summary: 'Mobile-first executive revenue & autonomy command center with continuous 5-minute catalog/backend synaptic sync.',
    deliverable: 'MC/1.0 + USSB/1.0 command dashboard pack + ASPE/1.0 workspace',
    unicornModules: ['mission-control', 'unicorn-site-synaptic-bridge'],
  },
  {
    id: 'unicorn:ai-cfo-agent',
    title: 'Autonomous AI CFO & Live P&L Ledger Agent',
    priceUsd: 399,
    tier: 'enterprise',
    group: 'unicorn-enterprise',
    summary: 'Automated treasury P&L ledger, unit-economics tracking, burn-rate guardrails & margin alerts directly from live settlements.',
    deliverable: 'ASPE/1.0 AI CFO workspace + live ledger integration blueprint + Ed25519 receipt',
    unicornModules: ['ai-cfo-agent', 'autonomous-treasury-reconciler'],
  },
  {
    id: 'unicorn:ai-sdr-sales-closer',
    title: 'Autonomous AI SDR & Sales Closer Pro Pipeline',
    priceUsd: 349,
    tier: 'enterprise',
    group: 'unicorn-enterprise',
    summary: 'Automated lead qualification queue, multi-step objection handling & verifiable proposal pipeline backed by live commerce APIs.',
    deliverable: 'ASPE/1.0 SDR + Sales Closer workspace + outbound playbook pack + Ed25519 receipt',
    unicornModules: ['ai-sdr-agent', 'ai-sales-closer-pro'],
  },
  {
    id: 'unicorn:enterprise-deal-desk',
    title: 'Enterprise Deal Desk & Automated Quote/RFP Engine',
    priceUsd: 449,
    tier: 'enterprise',
    group: 'unicorn-enterprise',
    summary: 'Deterministic B2B quote builder, volume tiering, multi-rail SOW packs & instant cryptographic approval receipts.',
    deliverable: 'ASPE/1.0 Deal Desk workspace + automated RFP/SOW generator + Ed25519 receipt',
    unicornModules: ['enterprise-deal-desk', 'autonomous-service-provisioning'],
  },
  {
    id: 'unicorn:enterprise-cloud-router',
    title: 'Enterprise Multi-Cloud AI Router & Global Load Balancer',
    priceUsd: 499,
    tier: 'enterprise',
    group: 'unicorn-enterprise',
    summary: 'Multi-provider failover routing, OpenAPI gateway generation & latency-aware cloud load balancing for production AI workloads.',
    deliverable: 'ASPE/1.0 Cloud Router workspace + OpenAPI spec + failover architecture pack',
    unicornModules: ['enterprise-cloud-router', 'neural-swarm-llm-cascade'],
  },
  {
    id: 'unicorn:dynamic-pricing-optimizer',
    title: 'Autonomous Dynamic Pricing & Elasticity Optimizer',
    priceUsd: 249,
    tier: 'pro',
    group: 'unicorn-revenue',
    summary: 'Real-time price elasticity tracking, conversion-bandit optimization & margin-floor protection across digital catalogs.',
    deliverable: 'ASPE/1.0 Pricing Optimizer workspace + telemetry integration pack + Ed25519 receipt',
    unicornModules: ['ai-personalized-pricing-auto', 'autonomous-recurring-revenue-engine'],
  },
  {
    id: 'unicorn:money-path-causal-twin',
    title: 'Money-Path Causal Twin & Revenue Drift Simulator',
    priceUsd: 599,
    tier: 'enterprise',
    group: 'unicorn-autonomy',
    summary: 'Continuous checkout-funnel digital twin that senses revenue bottlenecks, derives failure phases & triggers automated remediation.',
    deliverable: 'ASPE/1.0 Causal Twin workspace + funnel telemetry sensor pack + Ed25519 receipt',
    unicornModules: ['money-path-causal-twin', 'autonomous-runtime-immunity'],
  },
  {
    id: 'unicorn:ai-crisis-anticipator',
    title: 'AI Crisis Anticipator & Operational Impact Forecaster',
    priceUsd: 299,
    tier: 'enterprise',
    group: 'unicorn-sre',
    summary: 'Proactive outage, liquidity, and traffic-spike impact simulator with pre-emptive mitigation runbooks.',
    deliverable: 'ASPE/1.0 Crisis Forecaster workspace + simulation API blueprint + Ed25519 receipt',
    unicornModules: ['ai-crisis-anticipator', 'autonomous-runtime-immunity'],
  },
  {
    id: 'unicorn:legal-compliance-fortress',
    title: 'IP Ownership & Automated Licensing Compliance Pack',
    priceUsd: 279,
    tier: 'enterprise',
    group: 'unicorn-enterprise',
    summary: 'Cryptographic IP provenance registry, software license manifest verification & GDPR/DPA compliance documentation kit.',
    deliverable: 'ASPE/1.0 Compliance Fortress workspace + DPA/IP provenance pack + Ed25519 receipt',
    unicornModules: ['witness', 'autonomous-service-provisioning'],
  },
];

const ACADEMY_MODULAR_PRODUCTS = [
  {
    id: 'academy:campus-crypto-trading',
    title: 'Academy Standalone Campus: Crypto Trading Fundamentals',
    priceUsd: 49,
    tier: 'campus',
    group: 'academy-campus',
    summary: 'Complete Ed25519-signed playbooks on market microstructure, orderflow, liquidity sweeps & quantitative execution.',
    deliverable: 'Instant Academy campus unlock + 24/7 AI Mentor + Ed25519 certificate',
    unicornModules: ['academy', 'witness'],
  },
  {
    id: 'academy:campus-ai-automation',
    title: 'Academy Standalone Campus: AI Automation & Autonomous Agents',
    priceUsd: 49,
    tier: 'campus',
    group: 'academy-campus',
    summary: 'Build production AI agents, MCP servers, x402 monetized APIs & zero-human-loop workflows.',
    deliverable: 'Instant Academy campus unlock + 24/7 AI Mentor + Ed25519 certificate',
    unicornModules: ['academy', 'witness'],
  },
  {
    id: 'academy:campus-defi-onchain',
    title: 'Academy Standalone Campus: DeFi & On-Chain Intelligence',
    priceUsd: 49,
    tier: 'campus',
    group: 'academy-campus',
    summary: 'On-chain whale tracking, MEV defense, liquidity pool math & smart-contract risk auditing.',
    deliverable: 'Instant Academy campus unlock + 24/7 AI Mentor + Ed25519 certificate',
    unicornModules: ['academy', 'witness'],
  },
  {
    id: 'academy:campus-risk-management',
    title: 'Academy Standalone Campus: Quantitative Risk & Position Sizing',
    priceUsd: 49,
    tier: 'campus',
    group: 'academy-campus',
    summary: 'Kelly criterion, drawdown survival curves, volatility-adjusted sizing & Pre-Trade Thesis Notarization.',
    deliverable: 'Instant Academy campus unlock + 24/7 AI Mentor + Ed25519 certificate',
    unicornModules: ['academy', 'witness'],
  },
  {
    id: 'academy:campus-ai-monetization',
    title: 'Academy Standalone Campus: AI Agency & SaaS Monetization',
    priceUsd: 49,
    tier: 'campus',
    group: 'academy-campus',
    summary: 'Package autonomous AI services into recurring high-ticket B2B offers with verifiable cryptographic proofs.',
    deliverable: 'Instant Academy campus unlock + 24/7 AI Mentor + Ed25519 certificate',
    unicornModules: ['academy', 'witness'],
  },
  {
    id: 'academy:campus-macro-psychology',
    title: 'Academy Standalone Campus: Macro Cycles & Execution Psychology',
    priceUsd: 49,
    tier: 'campus',
    group: 'academy-campus',
    summary: 'Global liquidity cycles, halving regime analysis, tilt prevention & verifiable execution journaling.',
    deliverable: 'Instant Academy campus unlock + 24/7 AI Mentor + Ed25519 certificate',
    unicornModules: ['academy', 'witness'],
  },
  {
    id: 'academy:team-10seats',
    title: 'Verifiable Academy — Team 10-Seat License (-20% Volume Savings)',
    priceUsd: 792,
    tier: 'team',
    group: 'academy-enterprise',
    summary: '10 full Pro seats across all 6 campuses with shared Proof-of-Execution verification & team certificates.',
    deliverable: '10 active Academy Pro grants + Ed25519 cryptographic credentials',
    unicornModules: ['academy', 'witness'],
  },
  {
    id: 'academy:whitelabel-cert-api',
    title: 'Verifiable Academy — White-Label Ed25519 Certificate Issuer API',
    priceUsd: 499,
    tier: 'enterprise',
    group: 'academy-enterprise',
    summary: 'Issue branded, offline-verifiable Ed25519 skill & completion certificates programmatically from your own platform.',
    deliverable: 'White-label Ed25519 API workspace + verification widget + ASPE/1.0 receipt',
    unicornModules: ['academy', 'witness', 'autonomous-service-provisioning'],
  },
];

const ALL_EXPANSION_PRODUCTS = UNICORN_PRODUCTS.concat(ACADEMY_MODULAR_PRODUCTS);

function listExpansionProducts() {
  return ALL_EXPANSION_PRODUCTS.map((p) => Object.assign({}, p, {
    buyable: true,
    source: p.id.startsWith('academy:') ? 'academy-modular' : 'unicorn-catalog',
    checkoutUrl: `${PUBLIC_BASE}/checkout/?plan=${encodeURIComponent(p.id)}&amount=${encodeURIComponent(String(p.priceUsd))}`,
    rails: ['btc-direct', 'paypal', 'nowpayments', 'card'],
  }));
}

function getById(id) {
  const key = String(id || '').trim().toLowerCase();
  return ALL_EXPANSION_PRODUCTS.find((p) => p.id.toLowerCase() === key) || null;
}

function _bundleSecret() {
  return String(process.env.BUNDLE_SIGN_SECRET || process.env.JWT_SECRET || process.env.ADMIN_TOKEN || 'zeusai-bundle-hmac-v1').trim();
}

function signBundleToken(payload) {
  const data = Object.assign({ v: 1, iat: Math.floor(Date.now() / 1000), exp: Math.floor(Date.now() / 1000) + 7200 }, payload);
  const bodyB64 = Buffer.from(JSON.stringify(data), 'utf8').toString('base64url');
  const sig = crypto.createHmac('sha256', _bundleSecret()).update(bodyB64).digest('base64url');
  return `${bodyB64}.${sig}`;
}

function verifyBundleToken(token) {
  const raw = String(token || '').trim();
  const dot = raw.indexOf('.');
  if (dot <= 0) return { ok: false, error: 'malformed_bundle_token' };
  const bodyB64 = raw.slice(0, dot);
  const sig = raw.slice(dot + 1);
  const expected = crypto.createHmac('sha256', _bundleSecret()).update(bodyB64).digest('base64url');
  const a = Buffer.from(sig, 'utf8');
  const b = Buffer.from(expected, 'utf8');
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return { ok: false, error: 'invalid_bundle_signature' };
  }
  try {
    const parsed = JSON.parse(Buffer.from(bodyB64, 'base64url').toString('utf8'));
    if (parsed.exp && Math.floor(Date.now() / 1000) > Number(parsed.exp)) {
      return { ok: false, error: 'bundle_token_expired' };
    }
    if (!Array.isArray(parsed.bundleIds) || parsed.bundleIds.length === 0 || !(Number(parsed.finalUsd) > 0)) {
      return { ok: false, error: 'invalid_bundle_payload' };
    }
    return { ok: true, payload: parsed };
  } catch (_) {
    return { ok: false, error: 'corrupt_bundle_payload' };
  }
}

/**
 * Authoritative server-side price resolver for priced virtual SKUs (`unicorn:*` and `academy:*`).
 * Prevents client-side `$1.00` price tampering while supporting annual (-25%),
 * team seats (-20% for 10+), and referral (-10%) modifiers deterministically.
 */
function resolveCanonicalPricedVirtualUsd(serviceId, opts = {}) {
  const raw = String(serviceId || '').trim();
  const lower = raw.toLowerCase();
  if (!lower.startsWith('unicorn:') && !lower.startsWith('academy:')) return null;
  if (lower.startsWith('unicorn:bundle-')) return null; // must be verified via bundleToken

  const exact = getById(raw);
  if (exact && Number(exact.priceUsd) > 0) {
    let usd = Number(exact.priceUsd);
    if (opts.hasRef) usd = Math.round(usd * 0.90 * 100) / 100;
    return { priceUsd: usd, title: exact.title, canonical: true };
  }

  if (lower.startsWith('academy:')) {
    const sub = lower.slice('academy:'.length);
    const isAnnual = sub.includes('annual');
    const seatMatch = sub.match(/(\d+)seats?/);
    const seats = seatMatch ? Math.max(1, Math.min(500, parseInt(seatMatch[1], 10))) : 1;
    let baseMonthly = 29;
    let tierLabel = 'Starter';
    if (sub.startsWith('enterprise')) { baseMonthly = 299; tierLabel = 'Enterprise'; }
    else if (sub.startsWith('pro')) { baseMonthly = 99; tierLabel = 'Pro'; }
    else if (sub.startsWith('team')) { baseMonthly = 199; tierLabel = 'Team'; }
    else if (sub.startsWith('campus-')) { baseMonthly = 49; tierLabel = 'Campus'; }
    const baseUsd = isAnnual ? Math.round(baseMonthly * 12 * 0.75 * 100) / 100 : baseMonthly;
    let total = baseUsd * seats;
    if (seats >= 10) total = Math.round(total * 0.80 * 100) / 100;
    if (opts.hasRef) total = Math.round(total * 0.90 * 100) / 100;
    return {
      priceUsd: Math.round(total * 100) / 100,
      title: `ZeusAI Verifiable Academy · ${tierLabel}${isAnnual ? ' (Annual)' : ''}${seats > 1 ? ` · ${seats} seats` : ''}`,
      canonical: true,
    };
  }
  return null;
}

function _resolveAnyUnifiedSku(id) {
  const exact = getById(id);
  if (exact) return { id: exact.id, title: exact.title, priceUsd: Number(exact.priceUsd) };
  try {
    const ussb = require('./unicorn-site-synaptic-bridge');
    const unified = ussb.getUnifiedCatalog();
    const hit = (unified.items || []).find((i) => String(i.id || '').toLowerCase() === String(id || '').toLowerCase());
    if (hit && Number(hit.priceUsd) > 0) {
      return { id: hit.id, title: hit.title, priceUsd: Number(hit.priceUsd) };
    }
  } catch (_) {}
  return null;
}

function quoteAutonomousBundle(skuIds) {
  const uniqueIds = Array.from(new Set((Array.isArray(skuIds) ? skuIds : []).map((s) => String(s || '').trim()).filter(Boolean)));
  if (uniqueIds.length === 0) {
    return { ok: false, error: 'at_least_one_sku_required' };
  }
  const matched = [];
  for (const id of uniqueIds) {
    const found = _resolveAnyUnifiedSku(id);
    if (found) matched.push(found);
  }
  if (matched.length === 0) {
    return { ok: false, error: 'no_valid_skus_found' };
  }
  const subtotalUsd = Math.round(matched.reduce((acc, p) => acc + Number(p.priceUsd || 0), 0) * 100) / 100;
  const discountPct = matched.length >= 4 ? 25 : (matched.length >= 2 ? 15 : 0);
  const finalUsd = Math.round(subtotalUsd * (1 - discountPct / 100) * 100) / 100;
  const btcFinalUsd = Math.round(finalUsd * 0.90 * 100) / 100;
  const sortedIds = matched.map((m) => m.id).sort();
  const bundleHash = crypto.createHash('sha256').update(sortedIds.join('|')).digest('hex').slice(0, 10);
  const bundleSku = matched.length === 1 ? matched[0].id : `unicorn:bundle-${bundleHash}`;
  const bundleToken = matched.length > 1
    ? signBundleToken({ bundleSku, bundleIds: sortedIds, subtotalUsd, synergyDiscountPct: discountPct, finalUsd })
    : null;
  const tokParam = bundleToken ? `&bundleToken=${encodeURIComponent(bundleToken)}` : '';
  const checkoutUrl = `${PUBLIC_BASE}/checkout/?plan=${encodeURIComponent(bundleSku)}&amount=${encodeURIComponent(String(finalUsd))}${tokParam}`;

  return {
    ok: true,
    protocol: PROTOCOL,
    bundleSku,
    bundleIds: sortedIds,
    bundleToken,
    itemCount: matched.length,
    items: matched.map((m) => ({ id: m.id, title: m.title, priceUsd: m.priceUsd })),
    subtotalUsd,
    synergyDiscountPct: discountPct,
    bundleDiscountPct: discountPct,
    finalUsd,
    btcFinalUsd,
    checkoutUrl,
    rails: {
      btc: `${checkoutUrl}&rail=btc`,
      paypal: `${checkoutUrl}&rail=paypal`,
      card: `${checkoutUrl}&rail=card`,
      nowpayments: `${checkoutUrl}&rail=nowpayments`,
    },
  };
}

module.exports = {
  PROTOCOL,
  UNICORN_PRODUCTS,
  ACADEMY_MODULAR_PRODUCTS,
  ALL_EXPANSION_PRODUCTS,
  listExpansionProducts,
  getById,
  signBundleToken,
  verifyBundleToken,
  resolveCanonicalPricedVirtualUsd,
  quoteAutonomousBundle,
};
