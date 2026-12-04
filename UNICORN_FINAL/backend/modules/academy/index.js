// =====================================================================
// OWNERSHIP: Acest fișier este proprietatea exclusivă a lui Vladoi Ionut
// Email: vladoi_ionut@yahoo.com
// BTC Address: bc1q4f7e66z87mdfj56kz0dj5hvcnpmh0qh4wuv22e
// Module: ZeusAI Verifiable Academy — Orchestrator, Subscriptions & Live BTC Pricing
// =====================================================================

'use strict';

const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const lessons = require('./lessons');
const certificates = require('./certificates');
const signals = require('./signals');

const BTC_ADDRESS = (process.env.BTC_WALLET_ADDRESS || process.env.LEGAL_OWNER_BTC || 'bc1q4f7e66z87mdfj56kz0dj5hvcnpmh0qh4wuv22e').trim();
const DOMAIN = (process.env.PUBLIC_APP_URL || 'https://zeusai.pro').replace(/^['"]|['"]$/g, '').replace(/\/+$/, '');

const BASE_TIERS = [
  {
    id: 'free',
    name: 'Free',
    priceUsd: 0,
    interval: 'forever',
    summary: '3 signed demo lessons, no credit card',
    features: [
      '3 Ed25519-signed demo lessons',
      'Interactive position sizing calculator',
      'Public /witness.json verification access',
      'No credit card required',
    ],
    campusesIncluded: ['free-preview'],
  },
  {
    id: 'starter',
    name: 'Starter',
    priceUsd: 29,
    interval: 'month',
    summary: '1 full campus, signed certificates, community',
    features: [
      '1 full campus of your choice',
      'Ed25519-signed completion certificates (/witness/:id)',
      'Community forum access & verified leaderboard',
      'Cancel anytime',
    ],
    campusesIncluded: ['crypto-trading-fundamentals', 'ai-automation-business', 'risk-management'],
  },
  {
    id: 'pro',
    name: 'Pro',
    priceUsd: 99,
    interval: 'month',
    summary: 'All campuses, AI signals, templates, priority support',
    features: [
      'All 4 campuses unlocked (29 signed lessons)',
      'AI-generated educational signals (not financial advice)',
      'Production Node.js & Python automation templates',
      'Priority support + signed certificates',
    ],
    campusesIncluded: ['crypto-trading-fundamentals', 'ai-automation-business', 'defi-onchain-analysis', 'risk-management'],
  },
  {
    id: 'enterprise',
    name: 'Enterprise',
    priceUsd: 299,
    interval: 'month',
    summary: 'API access to signed deliveries, white-label',
    features: [
      'Everything in Pro for your organization',
      'Programmatic API access to signed lesson deliveries',
      'White-label Ed25519 certificate issuance',
      'Dedicated SLA & GDPR DPA compliance pack',
    ],
    campusesIncluded: ['crypto-trading-fundamentals', 'ai-automation-business', 'defi-onchain-analysis', 'risk-management'],
  },
];

let cachedBtcRate = { usd: 96666, source: 'fallback_reference', updatedAt: 0 };

async function getLiveBtcRateUsd() {
  const now = Date.now();
  if (cachedBtcRate.updatedAt > 0 && (now - cachedBtcRate.updatedAt) < 5 * 60 * 1000) {
    return cachedBtcRate;
  }
  if (process.env.NODE_ENV === 'test') {
    return { usd: 96666, source: 'test_reference', updatedAt: now };
  }
  try {
    const res = await fetch('https://api.coinbase.com/v2/prices/BTC-USD/spot', {
      headers: { 'User-Agent': 'ZeusAI-Academy/1.0 (+https://zeusai.pro)' },
      signal: AbortSignal.timeout(4000),
    });
    if (res.ok) {
      const data = await res.json();
      const amount = Number(data && data.data && data.data.amount);
      if (Number.isFinite(amount) && amount > 1000) {
        cachedBtcRate = { usd: amount, source: 'coinbase_spot', updatedAt: now };
        return cachedBtcRate;
      }
    }
  } catch (_) {}
  return cachedBtcRate;
}

function usdToBtc(usd, btcRateUsd) {
  if (!(usd > 0) || !(btcRateUsd > 0)) return 0;
  return Number((usd / btcRateUsd).toFixed(6));
}

async function getLivePricing() {
  const rate = await getLiveBtcRateUsd();
  const tiers = BASE_TIERS.map((t) => ({
    ...t,
    btcAmount: usdToBtc(t.priceUsd, rate.usd),
    btcRateUsd: Number(rate.usd.toFixed(2)),
    btcRateSource: rate.source,
    btcAddress: BTC_ADDRESS,
  }));
  return {
    ok: true,
    btcRateUsd: Number(rate.usd.toFixed(2)),
    btcRateSource: rate.source,
    btcAddress: BTC_ADDRESS,
    tiers,
    disclaimer: lessons.LEGAL_DISCLAIMER,
  };
}

function subDbPath() {
  return process.env.ACADEMY_DB || path.join(process.env.SNM_STATE_DIR || '/opt/zeusai/state', 'academy_subscriptions.sqlite');
}

function openSubDb() {
  const Database = require('better-sqlite3');
  const p = subDbPath();
  fs.mkdirSync(path.dirname(p), { recursive: true });
  const db = new Database(p);
  db.exec(`CREATE TABLE IF NOT EXISTS academy_subscriptions (
    id TEXT PRIMARY KEY,
    email TEXT NOT NULL,
    tier TEXT NOT NULL,
    status TEXT NOT NULL,
    amount_usd REAL NOT NULL,
    amount_btc REAL NOT NULL,
    btc_address TEXT NOT NULL,
    access_token TEXT NOT NULL,
    created_at TEXT NOT NULL,
    activated_at TEXT
  )`);
  return db;
}

async function createSubscription({ tier, email }) {
  const cleanTier = String(tier || '').trim().toLowerCase();
  const cleanEmail = String(email || '').trim().toLowerCase();
  const tierDef = BASE_TIERS.find((t) => t.id === cleanTier);
  if (!tierDef) return { ok: false, error: 'invalid_tier', validTiers: BASE_TIERS.map((t) => t.id) };
  if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
    return { ok: false, error: 'valid_email_required' };
  }

  const rate = await getLiveBtcRateUsd();
  const amountBtc = usdToBtc(tierDef.priceUsd, rate.usd);
  const subId = 'acad_sub_' + crypto.randomBytes(8).toString('hex');
  const accessToken = 'acad_tok_' + crypto.randomBytes(16).toString('hex');
  const nowIso = new Date().toISOString();
  const initialStatus = tierDef.priceUsd === 0 ? 'active' : 'pending';

  const db = openSubDb();
  try {
    db.prepare(`INSERT INTO academy_subscriptions
      (id, email, tier, status, amount_usd, amount_btc, btc_address, access_token, created_at, activated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`)
      .run(
        subId,
        cleanEmail,
        tierDef.id,
        initialStatus,
        tierDef.priceUsd,
        amountBtc,
        BTC_ADDRESS,
        accessToken,
        nowIso,
        initialStatus === 'active' ? nowIso : null
      );
  } finally {
    db.close();
  }

  return {
    ok: true,
    subscriptionId: subId,
    tier: tierDef.id,
    tierName: tierDef.name,
    status: initialStatus,
    amountUsd: tierDef.priceUsd,
    amountBtc,
    btcRateUsd: Number(rate.usd.toFixed(2)),
    btcAddress: BTC_ADDRESS,
    bitcoinUri: amountBtc > 0 ? `bitcoin:${BTC_ADDRESS}?amount=${amountBtc}&label=ZeusAI-Academy-${tierDef.id}` : null,
    accessToken,
    checkoutUrl: tierDef.priceUsd > 0 ? `${DOMAIN}/checkout/?plan=instant-website-audit&amount=${tierDef.priceUsd}&email=${encodeURIComponent(cleanEmail)}&rail=btc` : `${DOMAIN}/academy`,
    disclaimer: lessons.LEGAL_DISCLAIMER,
  };
}

function confirmSubscription(subscriptionId) {
  const cleanId = String(subscriptionId || '').trim();
  if (!cleanId) return { ok: false, error: 'subscription_id_required' };
  const db = openSubDb();
  try {
    const row = db.prepare('SELECT * FROM academy_subscriptions WHERE id = ?').get(cleanId);
    if (!row) return { ok: false, error: 'subscription_not_found' };
    const activatedAt = new Date().toISOString();
    db.prepare('UPDATE academy_subscriptions SET status = ?, activated_at = ? WHERE id = ?')
      .run('active', activatedAt, cleanId);
    return {
      ok: true,
      subscriptionId: row.id,
      tier: row.tier,
      status: 'active',
      activatedAt,
    };
  } finally {
    db.close();
  }
}

function verifySubscriptionToken(accessToken) {
  const clean = String(accessToken || '').trim();
  if (!clean) return null;
  const db = openSubDb();
  try {
    const row = db.prepare('SELECT * FROM academy_subscriptions WHERE access_token = ?').get(clean);
    if (!row || row.status !== 'active') return null;
    return row;
  } finally {
    db.close();
  }
}

function completeLesson({ accessToken, campus, lessonId }) {
  const sub = verifySubscriptionToken(accessToken);
  if (!sub) return { ok: false, error: 'active_subscription_required' };
  const campusObj = lessons.getCampusById(campus);
  if (!campusObj) return { ok: false, error: 'campus_not_found' };
  const lessonObj = campusObj.lessons.find((l) => l.id === String(lessonId || '').trim());
  if (!lessonObj) return { ok: false, error: 'lesson_not_found' };

  return certificates.issueCertificate({
    user_email: sub.email,
    campus: campusObj.id,
    lesson: `${lessonObj.id}: ${lessonObj.title}`,
    content: `${campusObj.name} | ${lessonObj.id} | ${lessonObj.title} | ${lessonObj.summary}`,
  });
}

module.exports = {
  LEGAL_DISCLAIMER: lessons.LEGAL_DISCLAIMER,
  BTC_ADDRESS,
  BASE_TIERS,
  getCampuses: lessons.getCampuses,
  getCampusById: lessons.getCampusById,
  getLessonsForCampus: lessons.getLessonsForCampus,
  getSignedSampleLesson: lessons.getSignedSampleLesson,
  issueCertificate: certificates.issueCertificate,
  getCertificate: certificates.getCertificate,
  getLeaderboard: certificates.getLeaderboard,
  verifyCertificate: certificates.verifyCertificate,
  getEducationalSignals: async () => {
    const rate = await getLiveBtcRateUsd();
    return signals.getEducationalSignals({ btcUsdRate: rate.usd });
  },
  getLiveBtcRateUsd,
  getLivePricing,
  createSubscription,
  confirmSubscription,
  verifySubscriptionToken,
  completeLesson,
};
