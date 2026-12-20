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
const evolution = require('./evolution');
const tutor = require('./tutor');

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
      'All 6 campuses unlocked (45 deep signed lessons)',
      '24/7 Interactive AI Mentor + Ed25519 signed answers',
      'AI-generated educational signals (not financial advice)',
      'Production Node.js, B2B agency & e-commerce templates',
    ],
    campusesIncluded: [
      'crypto-trading-fundamentals',
      'ai-automation-business',
      'defi-onchain-analysis',
      'risk-management',
      'ai-agency-client-acquisition',
      'ecommerce-automated-storefronts',
    ],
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
    campusesIncluded: [
      'crypto-trading-fundamentals',
      'ai-automation-business',
      'defi-onchain-analysis',
      'risk-management',
      'ai-agency-client-acquisition',
      'ecommerce-automated-storefronts',
    ],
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
  const tiers = BASE_TIERS.map((t) => {
    const annualUsd = t.priceUsd > 0 ? Math.round(t.priceUsd * 12 * 0.75) : 0; // -25% annual
    const annualSavingsUsd = t.priceUsd > 0 ? (t.priceUsd * 12) - annualUsd : 0;
    return {
      ...t,
      btcAmount: usdToBtc(t.priceUsd, rate.usd),
      annualUsd,
      annualMonthlyEquivalentUsd: t.priceUsd > 0 ? Number((annualUsd / 12).toFixed(2)) : 0,
      annualSavingsUsd,
      annualBtcAmount: usdToBtc(annualUsd, rate.usd),
      btcRateUsd: Number(rate.usd.toFixed(2)),
      btcRateSource: rate.source,
      btcAddress: BTC_ADDRESS,
    };
  });
  return {
    ok: true,
    btcRateUsd: Number(rate.usd.toFixed(2)),
    btcRateSource: rate.source,
    btcAddress: BTC_ADDRESS,
    annualDiscountPct: 25,
    teamVolumeDiscountPct: 20,
    teamVolumeMinSeats: 10,
    affiliateFriendDiscountPct: 10,
    affiliateCommissionPct: 20,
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

async function createSubscription({ tier, email, billing = 'monthly', seats = 1, refCode = '' }) {
  const cleanTier = String(tier || '').trim().toLowerCase();
  const cleanEmail = String(email || '').trim().toLowerCase();
  const cleanBilling = String(billing || 'monthly').trim().toLowerCase() === 'annual' ? 'annual' : 'monthly';
  const cleanSeats = Math.max(1, Math.min(250, Math.floor(Number(seats || 1) || 1)));
  const tierDef = BASE_TIERS.find((t) => t.id === cleanTier);
  if (!tierDef) return { ok: false, error: 'invalid_tier', validTiers: BASE_TIERS.map((t) => t.id) };
  if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
    return { ok: false, error: 'valid_email_required' };
  }

  let unitUsd = cleanBilling === 'annual' ? Math.round(tierDef.priceUsd * 12 * 0.75) : tierDef.priceUsd;
  let totalUsd = unitUsd * cleanSeats;
  const discountsApplied = [];
  if (cleanBilling === 'annual' && tierDef.priceUsd > 0) discountsApplied.push('25% Annual Billing');
  if (cleanSeats >= 10 && totalUsd > 0) {
    totalUsd = Number((totalUsd * 0.80).toFixed(2));
    discountsApplied.push('20% Team Volume (10+ seats)');
  }
  const aff = refCode ? evolution.getAffiliate(refCode) : null;
  if (aff && totalUsd > 0) {
    totalUsd = Number((totalUsd * 0.90).toFixed(2));
    discountsApplied.push(`10% Partner Referral (${aff.code})`);
  }

  const rate = await getLiveBtcRateUsd();
  const amountBtc = usdToBtc(totalUsd, rate.usd);
  const subId = 'acad_sub_' + crypto.randomBytes(8).toString('hex');
  const accessToken = 'acad_tok_' + crypto.randomBytes(16).toString('hex');
  const nowIso = new Date().toISOString();
  const initialStatus = totalUsd === 0 ? 'active' : 'pending';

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
        totalUsd,
        amountBtc,
        BTC_ADDRESS,
        accessToken,
        nowIso,
        initialStatus === 'active' ? nowIso : null
      );
  } finally {
    db.close();
  }

  try { evolution.recordTelemetry({ event: 'subscribe_intent' }); } catch (_) {}

  const academySku = `academy:${tierDef.id}-${cleanBilling}${cleanSeats > 1 ? ('-' + cleanSeats + 'seats') : ''}`;
  const checkoutBase = `${DOMAIN}/checkout/?plan=${encodeURIComponent(academySku)}&amount=${encodeURIComponent(String(totalUsd))}&email=${encodeURIComponent(cleanEmail)}`;

  return {
    ok: true,
    subscriptionId: subId,
    sku: academySku,
    tier: tierDef.id,
    tierName: tierDef.name,
    billing: cleanBilling,
    seats: cleanSeats,
    discountsApplied,
    affiliateCode: aff ? aff.code : null,
    status: initialStatus,
    amountUsd: totalUsd,
    amountBtc,
    btcRateUsd: Number(rate.usd.toFixed(2)),
    btcAddress: BTC_ADDRESS,
    bitcoinUri: amountBtc > 0 ? `bitcoin:${BTC_ADDRESS}?amount=${amountBtc}&label=ZeusAI-Academy-${tierDef.id}-${cleanBilling}` : null,
    accessToken,
    paymentRails: totalUsd > 0 ? {
      btc: `${checkoutBase}&rail=btc`,
      paypal: `${checkoutBase}&rail=paypal`,
      card: `${checkoutBase}&rail=card`,
      nowpayments: `${checkoutBase}&rail=nowpayments`,
    } : null,
    checkoutUrl: totalUsd > 0 ? `${checkoutBase}&rail=btc` : `${DOMAIN}/academy`,
    btcCheckoutUrl: totalUsd > 0 ? `${checkoutBase}&rail=btc` : `${DOMAIN}/academy`,
    paypalCheckoutUrl: totalUsd > 0 ? `${checkoutBase}&rail=paypal` : `${DOMAIN}/academy`,
    cardCheckoutUrl: totalUsd > 0 ? `${checkoutBase}&rail=card` : `${DOMAIN}/academy`,
    nowpaymentsCheckoutUrl: totalUsd > 0 ? `${checkoutBase}&rail=nowpayments` : `${DOMAIN}/academy`,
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

function isAuthorizedForCampus(sub, campusId) {
  if (!sub || sub.status !== 'active') return false;
  const tier = String(sub.tier || 'free').trim().toLowerCase();
  if (tier === 'free' || Number(sub.amount_usd || 0) <= 0) return false;
  if (tier === 'pro' || tier === 'enterprise') return true;
  const campus = lessons.getCampusById(campusId);
  if (!campus) return false;
  if (tier === 'starter') return campus.tier === 'starter';
  return tier === campus.id;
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

async function runAutonomousEvolutionCycle() {
  const rate = await getLiveBtcRateUsd();
  return evolution.runEvolutionCycle({ btcRateUsd: rate.usd });
}

// Autonomous background self-evolution heartbeat (every 6h, non-blocking unref)
if (process.env.NODE_ENV !== 'test') {
  const timer = setInterval(() => {
    runAutonomousEvolutionCycle().catch(() => {});
  }, 6 * 3600 * 1000);
  if (typeof timer.unref === 'function') timer.unref();
}

function activateFromCommerceOrder(order) {
  const svcId = String((order && (order.serviceId || order.plan)) || '').trim().toLowerCase();
  if (!svcId.startsWith('academy:')) return { ok: false, skipped: true };
  const email = String((order && order.buyer && order.buyer.email) || (order && order.email) || `order-${order.orderId || 'member'}@zeusai.pro`).trim().toLowerCase();
  const suffix = svcId.slice('academy:'.length);
  const tier = suffix.startsWith('enterprise') ? 'enterprise'
    : (suffix.startsWith('pro') || suffix.startsWith('defi')) ? 'pro'
      : 'starter';
  const amountUsd = Number((order && (order.subtotal_fiat || order.amountUsd || order.amount_usd || order.usd)) || 29);
  const subId = 'acad_ord_' + String((order && order.orderId) || crypto.randomBytes(6).toString('hex')).replace(/[^a-zA-Z0-9_-]/g, '');
  const tokenSecret = String(process.env.ACADEMY_TOKEN_SECRET || process.env.JWT_SECRET || process.env.ADMIN_TOKEN || '').trim() || crypto.randomBytes(24).toString('hex');
  const accessToken = 'acad_tok_' + crypto.createHmac('sha256', tokenSecret).update(`${subId}|${email}|zeusai-academy-grant`).digest('hex').slice(0, 32);
  const nowIso = new Date().toISOString();

  const db = openSubDb();
  try {
    db.prepare(`INSERT OR REPLACE INTO academy_subscriptions
      (id, email, tier, status, amount_usd, amount_btc, btc_address, access_token, created_at, activated_at)
      VALUES (?, ?, ?, 'active', ?, 0, ?, ?, ?, ?)`)
      .run(subId, email, tier, amountUsd, BTC_ADDRESS, accessToken, nowIso, nowIso);
  } finally {
    db.close();
  }
  try { evolution.recordTelemetry({ event: 'paid_conversion', revenueUsd: amountUsd }); } catch (_) {}
  return { ok: true, subscriptionId: subId, tier, status: 'active', accessToken, academyUrl: `${DOMAIN}/academy` };
}

function getMemberStatus(accessToken) {
  const sub = verifySubscriptionToken(accessToken);
  if (!sub) return { ok: false, active: false, error: 'inactive_or_invalid_token' };
  const tierDef = BASE_TIERS.find((t) => t.id === sub.tier) || BASE_TIERS[0];
  return {
    ok: true,
    active: true,
    subscriptionId: sub.id,
    tier: sub.tier,
    tierName: tierDef.name,
    campusesUnlocked: tierDef.campusesIncluded,
    activatedAt: sub.activated_at || sub.created_at,
  };
}

module.exports = {
  LEGAL_DISCLAIMER: lessons.LEGAL_DISCLAIMER,
  BTC_ADDRESS,
  BASE_TIERS,
  PROOF_QUIZ: evolution.PROOF_QUIZ,
  getCampuses: lessons.getCampuses,
  getCampusById: lessons.getCampusById,
  getLessonsForCampus: lessons.getLessonsForCampus,
  getFullSignedLesson: lessons.getFullSignedLesson,
  getSignedSampleLesson: lessons.getSignedSampleLesson,
  issueCertificate: certificates.issueCertificate,
  getCertificate: certificates.getCertificate,
  getLeaderboard: certificates.getLeaderboard,
  notarizeTradeThesis: certificates.notarizeTradeThesis,
  submitProofOfExecution: certificates.submitProofOfExecution,
  askAiTutor: tutor.askAiTutor,
  verifyCertificate: certificates.verifyCertificate,
  getEducationalSignals: async () => {
    const rate = await getLiveBtcRateUsd();
    return signals.getEducationalSignals({ btcUsdRate: rate.usd });
  },
  getLiveBtcRateUsd,
  getLivePricing,
  createSubscription,
  confirmSubscription,
  activateFromCommerceOrder,
  getMemberStatus,
  verifySubscriptionToken,
  isAuthorizedForCampus,
  completeLesson,
  selectWinningVariant: evolution.selectWinningVariant,
  recordTelemetry: evolution.recordTelemetry,
  enrollAffiliate: evolution.enrollAffiliate,
  verifyProofQuizAndIssueBadge: evolution.verifyProofQuizAndIssueBadge,
  runAutonomousEvolutionCycle,
  getEvolutionStatus: evolution.getEvolutionStatus,
};
