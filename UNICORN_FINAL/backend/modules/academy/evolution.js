// =====================================================================
// OWNERSHIP: Acest fișier este proprietatea exclusivă a lui Vladoi Ionut
// Email: vladoi_ionut@yahoo.com
// BTC Address: bc1q4f7e66z87mdfj56kz0dj5hvcnpmh0qh4wuv22e
// Protocol: AAEE/1.0 — Autonomous Academy Evolution, UCB1 Bandit, 20% Affiliate & Proof Quiz
// =====================================================================

'use strict';

const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const { signContract, verifyContract, publicKeyBase64 } = require('../witness/signer');
const certificates = require('./certificates');
const { LEGAL_DISCLAIMER } = require('./lessons');

const PROTOCOL = 'AAEE/1.0';
const DOMAIN = (process.env.PUBLIC_APP_URL || 'https://zeusai.pro')
  .replace(/^['"]|['"]$/g, '')
  .replace(/\/+$/, '');

const BANDIT_VARIANTS = [
  {
    id: 'proof_first_sample',
    badge: '🔐 Ed25519 VERIFIABLE EDUCATION · PROOF, NOT PROMISES',
    ctaLabel: 'Start free — get a signed sample lesson →',
    angle: 'Lead with instant Ed25519 signed sample lesson & live witness proof',
  },
  {
    id: 'guru_price_contrast',
    badge: '⚡ $29/MO VS $1,995 GURU COURSES · 100% CRYPTOGRAPHICALLY VERIFIABLE',
    ctaLabel: 'Get Free Signed Lesson & Save 95% vs Gurus →',
    angle: 'Highlight transparent $29/mo + -25% annual pricing vs $99-$2,997 guru platforms',
  },
  {
    id: 'quiz_instant_cert',
    badge: '🎓 PASS THE 2-MIN RISK QUIZ → EARN A FREE ED25519 CERTIFICATE',
    ctaLabel: 'Start Free Signed Lesson or Earn Proof Badge →',
    angle: 'Convert visitors via hands-on quantitative quiz & instant shareable /witness/:id proof',
  },
];

// Quantitative educational quiz (pure math — never financial advice)
const PROOF_QUIZ = [
  {
    id: 'q1',
    question: 'With $10,000 account equity, 1% max risk ($100), Entry = $100, and Stop = $95 ($5 stop distance), what is the exact position size?',
    options: ['10 units', '20 units', '50 units', '100 units'],
    correctIndex: 1, // $100 / $5 = 20 units
  },
  {
    id: 'q2',
    question: 'If an account suffers a 50% drawdown (from $10,000 to $5,000), what percentage gain is mathematically required to return to $10,000?',
    options: ['50%', '75%', '100%', '150%'],
    correctIndex: 2, // +100%
  },
  {
    id: 'q3',
    question: 'How can any third party verify a ZeusAI Academy certificate or lesson delivery?',
    options: [
      'By trusting a screenshot in a private chat',
      'By checking its SHA-256 hash & Ed25519 signature at /witness/:id',
      'By paying an extra verification fee',
      'Certificates cannot be verified publicly',
    ],
    correctIndex: 1,
  },
];

function dbPath() {
  return process.env.ACADEMY_DB || path.join(process.env.SNM_STATE_DIR || '/opt/zeusai/state', 'academy_subscriptions.sqlite');
}

function openDb() {
  const Database = require('better-sqlite3');
  const p = dbPath();
  fs.mkdirSync(path.dirname(p), { recursive: true });
  const db = new Database(p);
  db.exec(`CREATE TABLE IF NOT EXISTS academy_bandit_arms (
    variant_id TEXT PRIMARY KEY,
    impressions INTEGER NOT NULL DEFAULT 0,
    sample_downloads INTEGER NOT NULL DEFAULT 0,
    quiz_passes INTEGER NOT NULL DEFAULT 0,
    subscribe_intents INTEGER NOT NULL DEFAULT 0,
    paid_conversions INTEGER NOT NULL DEFAULT 0,
    confirmed_revenue_usd REAL NOT NULL DEFAULT 0,
    updated_at TEXT NOT NULL
  )`);
  db.exec(`CREATE TABLE IF NOT EXISTS academy_affiliates (
    code TEXT PRIMARY KEY,
    partner_handle TEXT NOT NULL,
    payout_btc TEXT,
    commission_pct INTEGER NOT NULL DEFAULT 20,
    friend_discount_pct INTEGER NOT NULL DEFAULT 10,
    clicks INTEGER NOT NULL DEFAULT 0,
    conversions INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL
  )`);
  db.exec(`CREATE TABLE IF NOT EXISTS academy_evolution_log (
    seq INTEGER PRIMARY KEY AUTOINCREMENT,
    cycle_at TEXT NOT NULL,
    btc_rate_usd REAL,
    active_variant TEXT NOT NULL,
    total_impressions INTEGER NOT NULL,
    total_conversions INTEGER NOT NULL,
    prev_hash TEXT NOT NULL,
    entry_hash TEXT NOT NULL,
    signature TEXT NOT NULL,
    pubkey TEXT NOT NULL,
    summary_json TEXT NOT NULL
  )`);

  const now = new Date().toISOString();
  const ins = db.prepare(`INSERT OR IGNORE INTO academy_bandit_arms (variant_id, updated_at) VALUES (?, ?)`);
  for (const v of BANDIT_VARIANTS) ins.run(v.id, now);
  return db;
}

function getBanditArms() {
  const db = openDb();
  try {
    const rows = db.prepare('SELECT * FROM academy_bandit_arms').all();
    return BANDIT_VARIANTS.map((v) => {
      const r = rows.find((x) => x.variant_id === v.id) || {};
      return {
        ...v,
        impressions: Number(r.impressions || 0),
        sample_downloads: Number(r.sample_downloads || 0),
        quiz_passes: Number(r.quiz_passes || 0),
        subscribe_intents: Number(r.subscribe_intents || 0),
        paid_conversions: Number(r.paid_conversions || 0),
        confirmed_revenue_usd: Number(r.confirmed_revenue_usd || 0),
      };
    });
  } finally {
    db.close();
  }
}

function selectWinningVariant() {
  const arms = getBanditArms();
  const totalPulls = arms.reduce((s, a) => s + Math.max(1, a.impressions), 0);
  let best = arms[0];
  let bestScore = -Infinity;
  for (const a of arms) {
    const pulls = Math.max(1, a.impressions);
    const reward = (a.confirmed_revenue_usd * 1.0)
      + (a.paid_conversions * 25)
      + (a.subscribe_intents * 3)
      + (a.quiz_passes * 2)
      + (a.sample_downloads * 1);
    const mean = reward / pulls;
    const ucb = mean + Math.sqrt((2 * Math.log(totalPulls + 1)) / pulls);
    if (ucb > bestScore) {
      bestScore = ucb;
      best = a;
    }
  }
  return {
    ok: true,
    protocol: PROTOCOL,
    inventsMetrics: false,
    selected: best,
    ucbScore: Number(bestScore.toFixed(4)),
    arms,
  };
}

function recordTelemetry({ variantId = 'proof_first_sample', event = 'impression', revenueUsd = 0 }) {
  const validVariant = BANDIT_VARIANTS.find((v) => v.id === String(variantId || '').trim())
    ? String(variantId).trim()
    : BANDIT_VARIANTS[0].id;
  const ev = String(event || '').trim().toLowerCase();
  const colMap = {
    impression: 'impressions',
    sample_download: 'sample_downloads',
    quiz_pass: 'quiz_passes',
    subscribe_intent: 'subscribe_intents',
    paid_conversion: 'paid_conversions',
  };
  const col = colMap[ev];
  if (!col) return { ok: false, error: 'invalid_event', validEvents: Object.keys(colMap) };

  const db = openDb();
  try {
    const now = new Date().toISOString();
    db.prepare(`UPDATE academy_bandit_arms SET ${col} = ${col} + 1, confirmed_revenue_usd = confirmed_revenue_usd + ?, updated_at = ? WHERE variant_id = ?`)
      .run(ev === 'paid_conversion' ? Math.max(0, Number(revenueUsd || 0)) : 0, now, validVariant);
    return { ok: true, protocol: PROTOCOL, variantId: validVariant, event: ev };
  } finally {
    db.close();
  }
}

function enrollAffiliate({ handle, payoutBtc = '' }) {
  const cleanHandle = String(handle || '').trim().replace(/[^a-zA-Z0-9._-]/g, '').slice(0, 48);
  if (!cleanHandle || cleanHandle.length < 2) {
    return { ok: false, error: 'valid_handle_required' };
  }
  const cleanBtc = String(payoutBtc || '').trim();
  const validBtc = cleanBtc && /^(bc1|[13])[a-zA-HJ-NP-Z0-9]{20,62}$/.test(cleanBtc) ? cleanBtc : null;
  const code = 'acad_' + crypto.createHash('sha256').update(cleanHandle.toLowerCase() + '|zeusai-academy-aff').digest('hex').slice(0, 10);
  const now = new Date().toISOString();

  const db = openDb();
  try {
    db.prepare(`INSERT OR IGNORE INTO academy_affiliates (code, partner_handle, payout_btc, commission_pct, friend_discount_pct, created_at)
      VALUES (?, ?, ?, 20, 10, ?)`)
      .run(code, cleanHandle, validBtc, now);
    if (validBtc) {
      db.prepare('UPDATE academy_affiliates SET payout_btc = ? WHERE code = ?').run(validBtc, code);
    }
    const row = db.prepare('SELECT * FROM academy_affiliates WHERE code = ?').get(code);
    return {
      ok: true,
      protocol: PROTOCOL,
      code: row.code,
      partnerHandle: row.partner_handle,
      payoutBtcSet: Boolean(row.payout_btc),
      commissionPct: row.commission_pct,
      friendDiscountPct: row.friend_discount_pct,
      referralUrl: `${DOMAIN}/academy?ref=${encodeURIComponent(row.code)}`,
      clicks: row.clicks,
      conversions: row.conversions,
    };
  } finally {
    db.close();
  }
}

function getAffiliate(code) {
  const clean = String(code || '').trim();
  if (!clean) return null;
  const db = openDb();
  try {
    return db.prepare('SELECT * FROM academy_affiliates WHERE code = ?').get(clean) || null;
  } finally {
    db.close();
  }
}

function verifyProofQuizAndIssueBadge({ email, answers }) {
  const cleanEmail = String(email || '').trim().toLowerCase();
  if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
    return { ok: false, error: 'valid_email_required' };
  }
  if (!Array.isArray(answers) || answers.length !== PROOF_QUIZ.length) {
    return { ok: false, error: 'all_3_answers_required' };
  }

  let correct = 0;
  const results = PROOF_QUIZ.map((q, idx) => {
    const pass = Number(answers[idx]) === q.correctIndex;
    if (pass) correct += 1;
    return { id: q.id, pass };
  });

  if (correct < PROOF_QUIZ.length) {
    return {
      ok: false,
      passed: false,
      score: correct,
      total: PROOF_QUIZ.length,
      results,
      message: `You scored ${correct}/${PROOF_QUIZ.length}. Review the position sizing & drawdown formulas above and retry to earn your Ed25519 Proof Badge.`,
    };
  }

  const cert = certificates.issueCertificate({
    user_email: cleanEmail,
    campus: 'risk-management',
    lesson: 'Proof Quiz: Quantitative Risk & Ed25519 Verification (3/3)',
    content: `ZeusAI Academy Quantitative Risk Proof Quiz passed 3/3 on ${new Date().toISOString()}`,
  });
  recordTelemetry({ variantId: 'quiz_instant_cert', event: 'quiz_pass' });

  return {
    ok: true,
    passed: true,
    score: correct,
    total: PROOF_QUIZ.length,
    certificate: cert,
    shareText: `I just passed the ZeusAI Verifiable Academy Risk Math Proof Quiz (3/3) and earned an Ed25519-signed certificate: ${DOMAIN}${cert.certificate_url}`,
    disclaimer: LEGAL_DISCLAIMER,
  };
}

function runEvolutionCycle({ btcRateUsd = null } = {}) {
  const winner = selectWinningVariant();
  const totalImpressions = winner.arms.reduce((s, a) => s + a.impressions, 0);
  const totalConversions = winner.arms.reduce((s, a) => s + a.paid_conversions, 0);
  const cycleAt = new Date().toISOString();

  const db = openDb();
  try {
    const prev = db.prepare('SELECT entry_hash FROM academy_evolution_log ORDER BY seq DESC LIMIT 1').get();
    const prevHash = (prev && prev.entry_hash) || '0'.repeat(64);
    const payload = {
      protocol: PROTOCOL,
      cycle_at: cycleAt,
      btc_rate_usd: Number(btcRateUsd) > 0 ? Number(Number(btcRateUsd).toFixed(2)) : null,
      active_variant: winner.selected.id,
      ucb_score: winner.ucbScore,
      total_impressions: totalImpressions,
      total_conversions: totalConversions,
      prev_hash: prevHash,
      invents_metrics: false,
    };
    const entryHash = crypto.createHash('sha256').update(JSON.stringify(payload)).digest('hex');
    const signed = signContract({ ...payload, entry_hash: entryHash });

    db.prepare(`INSERT INTO academy_evolution_log
      (cycle_at, btc_rate_usd, active_variant, total_impressions, total_conversions, prev_hash, entry_hash, signature, pubkey, summary_json)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`)
      .run(
        cycleAt,
        payload.btc_rate_usd,
        payload.active_variant,
        totalImpressions,
        totalConversions,
        prevHash,
        entryHash,
        signed.signature,
        signed.pubkey,
        JSON.stringify(payload)
      );

    return {
      ok: true,
      protocol: PROTOCOL,
      payload,
      entry_hash: entryHash,
      signature: signed.signature,
      pubkey: signed.pubkey,
      verified: verifyContract(signed),
    };
  } finally {
    db.close();
  }
}

function getEvolutionStatus() {
  const winner = selectWinningVariant();
  const db = openDb();
  try {
    const countRow = db.prepare('SELECT COUNT(*) AS total FROM academy_evolution_log').get();
    const latest = db.prepare('SELECT * FROM academy_evolution_log ORDER BY seq DESC LIMIT 5').all();
    const affRow = db.prepare('SELECT COUNT(*) AS total FROM academy_affiliates').get();
    return {
      ok: true,
      protocol: PROTOCOL,
      inventsMetrics: false,
      activeVariant: winner.selected,
      ucbScore: winner.ucbScore,
      arms: winner.arms,
      evolutionCyclesLogged: Number(countRow && countRow.total || 0),
      enrolledAffiliates: Number(affRow && affRow.total || 0),
      recentCycles: latest.map((r) => ({
        seq: r.seq,
        cycleAt: r.cycle_at,
        activeVariant: r.active_variant,
        btcRateUsd: r.btc_rate_usd,
        entryHash: r.entry_hash,
        prevHash: r.prev_hash,
      })),
      pubkey: publicKeyBase64(),
    };
  } finally {
    db.close();
  }
}

module.exports = {
  PROTOCOL,
  BANDIT_VARIANTS,
  PROOF_QUIZ,
  getBanditArms,
  selectWinningVariant,
  recordTelemetry,
  enrollAffiliate,
  getAffiliate,
  verifyProofQuizAndIssueBadge,
  runEvolutionCycle,
  getEvolutionStatus,
};
