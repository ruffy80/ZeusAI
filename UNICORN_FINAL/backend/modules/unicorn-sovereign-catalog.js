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
    title: 'Zero-Dependency Multi-Rail Checkout Stack (BTC · PayPal · NOWPayments · Stripe)',
    priceUsd: 599,
    tier: 'enterprise',
    group: 'unicorn-revenue',
    summary: 'Complete self-custody BTC + PayPal + NOWPayments + native Stripe Checkout & HMAC-SHA256 webhook architecture.',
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

function quoteAutonomousBundle(skuIds) {
  const uniqueIds = Array.from(new Set((Array.isArray(skuIds) ? skuIds : []).map((s) => String(s || '').trim()).filter(Boolean)));
  if (uniqueIds.length === 0) {
    return { ok: false, error: 'at_least_one_sku_required' };
  }
  const matched = [];
  for (const id of uniqueIds) {
    const found = getById(id);
    if (found) matched.push(found);
  }
  if (matched.length === 0) {
    return { ok: false, error: 'no_valid_skus_found' };
  }
  const subtotalUsd = matched.reduce((acc, p) => acc + Number(p.priceUsd || 0), 0);
  const discountPct = matched.length >= 4 ? 25 : (matched.length >= 2 ? 15 : 0);
  const finalUsd = Math.round(subtotalUsd * (1 - discountPct / 100) * 100) / 100;
  const btcFinalUsd = Math.round(finalUsd * 0.90 * 100) / 100;
  const bundleHash = crypto.createHash('sha256').update(matched.map((m) => m.id).sort().join('|')).digest('hex').slice(0, 10);
  const bundleSku = matched.length === 1 ? matched[0].id : `unicorn:bundle-${bundleHash}`;
  const checkoutUrl = `${PUBLIC_BASE}/checkout/?plan=${encodeURIComponent(bundleSku)}&amount=${encodeURIComponent(String(finalUsd))}`;

  return {
    ok: true,
    protocol: PROTOCOL,
    bundleSku,
    itemCount: matched.length,
    items: matched.map((m) => ({ id: m.id, title: m.title, priceUsd: m.priceUsd })),
    subtotalUsd,
    synergyDiscountPct: discountPct,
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
  quoteAutonomousBundle,
};
