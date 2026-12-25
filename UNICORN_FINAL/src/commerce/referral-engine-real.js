// =====================================================================
// referral-engine-real.js — REAL referral system with SQLite persistence
// Replaces the random ZEUS-XXXXXX coupon generator. Each customer gets one
// stable code, every redemption is tracked, viral coefficient is computed
// from durable data — no Math.random.
// EN+RO bilingual logs preserved.
// =====================================================================

'use strict';

const path = require('path');
const fs = require('fs');
const crypto = require('crypto');

// Centralised credential manager — auto-generates REFERRAL_SECRET on first
// boot and persists it in data/runtime-secrets.json so codes stay stable
// across PM2 reloads / cluster workers / future deploys.
let secretsMod = null;
try { secretsMod = require('../config/secrets'); } catch (_) {}
function _secret(name, fallback) {
  if (secretsMod && typeof secretsMod.getSecret === 'function') {
    return secretsMod.getSecret(name, fallback);
  }
  return process.env[name] || fallback;
}

const DATA_DIR = path.resolve(__dirname, '..', '..', 'data', 'commerce');
function dbFile() {
  if (process.env.NODE_ENV === 'test' && process.env.REFERRAL_DB_FILE) return process.env.REFERRAL_DB_FILE;
  return path.join(DATA_DIR, 'referrals.sqlite');
}

// Canonical public referral terms (single source of truth for every
// surface): referrer earns 20% of the referred order, buyer gets 10% off,
// BTC payouts are manual (pending ledger -> owner sends BTC -> txid stored).
// Env overrides (REFERRAL_PAYOUT_PCT / REFERRAL_DISCOUNT_PCT) still win at
// mint time; these defaults are what public copy must state.
const DEFAULT_PAYOUT_PCT = 20;
const DEFAULT_DISCOUNT_PCT = 10;
const REFERRAL_TERMS_LABEL = 'Earn 20% referral commission (buyer gets 10% off; BTC payouts are manual)';

let db = null;
let usingSqlite = false;
let memoryStore = { codes: [], redemptions: [] };

let _inited = false;
function _init() {
  if (_inited) return;
  _inited = true;
  try {
    const Database = require('better-sqlite3');
    const file = dbFile();
    fs.mkdirSync(path.dirname(file), { recursive: true });
    db = new Database(file);
    db.pragma('journal_mode = WAL');
    db.pragma('synchronous = NORMAL');
    db.exec(`
      CREATE TABLE IF NOT EXISTS referral_codes (
        code TEXT PRIMARY KEY,
        owner_email TEXT NOT NULL COLLATE NOCASE,
        owner_customer_id TEXT,
        created_at TEXT NOT NULL,
        discount_pct INTEGER DEFAULT 10,
        payout_pct INTEGER DEFAULT 20,
        active INTEGER DEFAULT 1,
        issued INTEGER DEFAULT 0
      );
      CREATE INDEX IF NOT EXISTS idx_referral_owner ON referral_codes(owner_email);
      CREATE TABLE IF NOT EXISTS referral_redemptions (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        code TEXT NOT NULL,
        referred_email TEXT COLLATE NOCASE,
        order_id TEXT,
        amount_usd REAL DEFAULT 0,
        payout_usd REAL DEFAULT 0,
        payout_status TEXT DEFAULT 'pending',
        payout_btc_txid TEXT,
        redeemed_at TEXT NOT NULL,
        FOREIGN KEY (code) REFERENCES referral_codes(code)
      );
      CREATE INDEX IF NOT EXISTS idx_redemption_code ON referral_redemptions(code);
      CREATE INDEX IF NOT EXISTS idx_redemption_email ON referral_redemptions(referred_email);
    `);
    // Migration: issued flag separates legitimately issued codes from
    // tracking-only codes minted by the public ?ref= tracker. Legacy rows
    // keep issued=1 only when they look legitimately issued (deterministic
    // ZEUS-* customer code, or an explicit non-default owner); public-minted
    // rows (default owner) are demoted to tracking-only with 0% terms.
    try {
      const cols = db.prepare('PRAGMA table_info(referral_codes)').all().map((r) => r.name);
      if (!cols.includes('issued')) {
        db.exec('ALTER TABLE referral_codes ADD COLUMN issued INTEGER DEFAULT 0');
        const defaults = ['affiliate@zeusai.pro',
          String(process.env.OWNER_EMAIL || '').trim().toLowerCase(),
          String(process.env.ADMIN_EMAIL || '').trim().toLowerCase()].filter(Boolean);
        const placeholders = defaults.map(() => '?').join(',');
        db.prepare(`UPDATE referral_codes SET issued = 1
          WHERE code LIKE 'ZEUS-%' OR lower(owner_email) NOT IN (${placeholders})`).run(...defaults);
        db.prepare('UPDATE referral_codes SET discount_pct = 0, payout_pct = 0 WHERE issued = 0').run();
      }
    } catch (e) { console.warn('[referral-real] issued migration:', e.message); }
    usingSqlite = true;
    console.log('[referral-real] SQLite WAL active at ' + file);
  } catch (e) {
    console.warn('[referral-real] SQLite unavailable, falling back to memory:', e.message);
    usingSqlite = false;
    db = null;
  }
}

function _newCode(email) {
  // Deterministic but non-guessable code: 8 hex chars from sha256(email + secret).
  // Stable across regenerations — same customer always gets same code.
  // Secret is sourced from the central secrets module (auto-generated on first boot).
  const secret = _secret('REFERRAL_SECRET', 'zeusai-default-2026');
  const seed = String(email).toLowerCase() + ':' + secret;
  const hex = crypto.createHash('sha256').update(seed).digest('hex').slice(0, 8).toUpperCase();
  return 'ZEUS-' + hex;
}

function getOrCreateCode(email, customerId = null) {
  _init();
  const ownerEmail = String(email || '').trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(ownerEmail)) throw new Error('invalid_email');
  const code = _newCode(ownerEmail);
  const discountPct = Math.max(1, Math.min(50, parseInt(_secret('REFERRAL_DISCOUNT_PCT', String(DEFAULT_DISCOUNT_PCT)), 10)));
  const payoutPct = Math.max(1, Math.min(50, parseInt(_secret('REFERRAL_PAYOUT_PCT', String(DEFAULT_PAYOUT_PCT)), 10)));

  if (usingSqlite && db) {
    const existing = db.prepare('SELECT * FROM referral_codes WHERE code = ?').get(code);
    if (existing && existing.issued) return { ...existing, isNew: false };
    if (existing) {
      // Claiming a tracking-only code through legitimate issuance.
      db.prepare('UPDATE referral_codes SET owner_email = ?, owner_customer_id = ?, discount_pct = ?, payout_pct = ?, issued = 1, active = 1 WHERE code = ?')
        .run(ownerEmail, customerId, discountPct, payoutPct, code);
      return { code, owner_email: ownerEmail, owner_customer_id: customerId, discount_pct: discountPct, payout_pct: payoutPct, active: 1, issued: 1, isNew: false };
    }
    db.prepare(`INSERT INTO referral_codes (code, owner_email, owner_customer_id, created_at, discount_pct, payout_pct, active, issued) VALUES (?,?,?,?,?,?,1,1)`)
      .run(code, ownerEmail, customerId, new Date().toISOString(), discountPct, payoutPct);
    return { code, owner_email: ownerEmail, owner_customer_id: customerId, discount_pct: discountPct, payout_pct: payoutPct, active: 1, issued: 1, isNew: true };
  }
  // Memory fallback
  let existing = memoryStore.codes.find((c) => c.code === code);
  if (existing && existing.issued) return { ...existing, isNew: false };
  if (existing) {
    Object.assign(existing, { owner_email: ownerEmail, owner_customer_id: customerId, discount_pct: discountPct, payout_pct: payoutPct, active: 1, issued: 1 });
    return { ...existing, isNew: false };
  }
  const rec = { code, owner_email: ownerEmail, owner_customer_id: customerId, discount_pct: discountPct, payout_pct: payoutPct, active: 1, issued: 1, created_at: new Date().toISOString() };
  memoryStore.codes.push(rec);
  return { ...rec, isNew: true };
}

function lookupCode(code) {
  _init();
  if (!code) return null;
  const c = String(code).trim().toUpperCase();
  if (usingSqlite && db) {
    return db.prepare('SELECT * FROM referral_codes WHERE code = ? AND active = 1').get(c) || null;
  }
  return memoryStore.codes.find((x) => x.code === c && x.active) || null;
}

/**
 * Ensure a free-form URL ?ref= CODE exists in the ledger for attribution.
 *
 * Pricing-floor hardening: a bare public ?ref= (GET /tools/ref-track)
 * creates a TRACKING-ONLY code — discount_pct=0, payout_pct=0, issued=0 —
 * which checkout must not honour and which earns no commission. A code
 * becomes issued (discount + payout) only through legitimate issuance:
 * a server caller asserting an explicit ownerEmail (post-pay mint, agent
 * program, channel codes), opts.issued === true, the configured owner
 * referral code, getOrCreateCode(), or claimTrackedCode().
 */
function _isIssuance(opts, code) {
  if (opts && opts.issued === true) return true;
  if (opts && String(opts.ownerEmail || '').trim()) return true;
  const ownerCode = String(process.env.OWNER_REFERRAL_CODE || '').trim().toUpperCase();
  return Boolean(ownerCode && code === ownerCode);
}

function ensureTrackedCode(code, opts) {
  _init();
  const c = String(code || '').trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '').slice(0, 32);
  if (c.length < 3) return null;
  const issuance = _isIssuance(opts, c);
  const existing = lookupCode(c);
  if (existing) {
    if (issuance && !existing.issued) {
      return claimTrackedCode(c, (opts && opts.ownerEmail) || existing.owner_email);
    }
    return { ...existing, isNew: false };
  }
  const ownerEmail = String((opts && opts.ownerEmail) || process.env.OWNER_EMAIL || process.env.ADMIN_EMAIL || 'affiliate@zeusai.pro')
    .trim().toLowerCase().slice(0, 254);
  const discountPct = issuance
    ? Math.max(1, Math.min(50, parseInt(_secret('REFERRAL_DISCOUNT_PCT', String(DEFAULT_DISCOUNT_PCT)), 10)))
    : 0;
  const payoutPct = issuance
    ? Math.max(1, Math.min(50, parseInt(_secret('REFERRAL_PAYOUT_PCT', String(DEFAULT_PAYOUT_PCT)), 10)))
    : 0;
  const issued = issuance ? 1 : 0;
  const now = new Date().toISOString();
  if (usingSqlite && db) {
    db.prepare(`INSERT OR IGNORE INTO referral_codes (code, owner_email, owner_customer_id, created_at, discount_pct, payout_pct, active, issued) VALUES (?,?,?,?,?,?,1,?)`)
      .run(c, ownerEmail, (opts && opts.ownerCustomerId) || null, now, discountPct, payoutPct, issued);
    const row = lookupCode(c);
    return row ? { ...row, isNew: true } : { code: c, owner_email: ownerEmail, discount_pct: discountPct, payout_pct: payoutPct, active: 1, issued, isNew: true };
  }
  const rec = { code: c, owner_email: ownerEmail, owner_customer_id: null, discount_pct: discountPct, payout_pct: payoutPct, active: 1, issued, created_at: now };
  memoryStore.codes.push(rec);
  return { ...rec, isNew: true };
}

/**
 * Claim/issue a tracking-only code for a verified owner. Already-issued
 * codes cannot be re-claimed by a different owner.
 */
function claimTrackedCode(code, ownerEmail) {
  _init();
  const c = String(code || '').trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '').slice(0, 32);
  const owner = String(ownerEmail || '').trim().toLowerCase().slice(0, 254);
  if (c.length < 3) throw new Error('invalid_referral_code');
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(owner)) throw new Error('invalid_email');
  const existing = lookupCode(c);
  if (existing && existing.issued && existing.owner_email !== owner) {
    throw new Error('referral_code_already_issued');
  }
  const discountPct = Math.max(1, Math.min(50, parseInt(_secret('REFERRAL_DISCOUNT_PCT', String(DEFAULT_DISCOUNT_PCT)), 10)));
  const payoutPct = Math.max(1, Math.min(50, parseInt(_secret('REFERRAL_PAYOUT_PCT', String(DEFAULT_PAYOUT_PCT)), 10)));
  if (usingSqlite && db) {
    if (existing) {
      db.prepare('UPDATE referral_codes SET owner_email = ?, discount_pct = ?, payout_pct = ?, issued = 1, active = 1 WHERE code = ?')
        .run(owner, discountPct, payoutPct, c);
    } else {
      db.prepare(`INSERT INTO referral_codes (code, owner_email, owner_customer_id, created_at, discount_pct, payout_pct, active, issued) VALUES (?,?,?,?,?,?,1,1)`)
        .run(c, owner, null, new Date().toISOString(), discountPct, payoutPct);
    }
    return { ...lookupCode(c), isNew: !existing };
  }
  if (existing) {
    Object.assign(existing, { owner_email: owner, discount_pct: discountPct, payout_pct: payoutPct, active: 1, issued: 1 });
    return { ...existing, isNew: false };
  }
  const rec = { code: c, owner_email: owner, owner_customer_id: null, discount_pct: discountPct, payout_pct: payoutPct, active: 1, issued: 1, created_at: new Date().toISOString() };
  memoryStore.codes.push(rec);
  return { ...rec, isNew: true };
}

function recordRedemption({ code, referredEmail, orderId, amountUsd }) {
  _init();
  // Only codes that already exist in the DB can redeem. A client-supplied
  // ?ref= must never auto-register itself into a payout-bearing code.
  const c = lookupCode(code);
  if (!c) throw new Error('unknown_referral_code');
  // Tracking-only codes (public ?ref= minting) earn no commission.
  if (!c.issued) throw new Error('referral_code_not_issued');
  const refEmail = String(referredEmail || '').trim().toLowerCase();
  // Prevent self-referral.
  if (refEmail && refEmail === c.owner_email) throw new Error('self_referral_forbidden');
  const usd = Math.max(0, Number(amountUsd || 0));
  const payoutUsd = Math.round(usd * ((Number(c.payout_pct) || 0) / 100) * 100) / 100;
  const now = new Date().toISOString();

  // Idempotent on order_id — never double-pay a commission for one invoice.
  if (usingSqlite && db && orderId) {
    const prior = db.prepare('SELECT id FROM referral_redemptions WHERE order_id = ? LIMIT 1').get(String(orderId));
    if (prior) return { ok: true, id: prior.id, code: c.code, payoutUsd, payoutStatus: 'pending', duplicate: true };
  } else if (orderId) {
    const prior = memoryStore.redemptions.find((r) => r.orderId === orderId);
    if (prior) return { ok: true, ...prior, duplicate: true };
  }

  if (usingSqlite && db) {
    const r = db.prepare(`INSERT INTO referral_redemptions (code, referred_email, order_id, amount_usd, payout_usd, payout_status, redeemed_at) VALUES (?,?,?,?,?,?,?)`)
      .run(c.code, refEmail || null, orderId || null, usd, payoutUsd, 'pending', now);
    return { ok: true, id: r.lastInsertRowid, code: c.code, payoutUsd, payoutStatus: 'pending' };
  }
  const rec = { id: memoryStore.redemptions.length + 1, code: c.code, referredEmail: refEmail, orderId, amountUsd: usd, payoutUsd, payoutStatus: 'pending', redeemedAt: now };
  memoryStore.redemptions.push(rec);
  return { ok: true, ...rec };
}

function clawbackRedemption(orderId) {
  _init();
  const oid = String(orderId || '');
  if (!oid) return { ok: false, error: 'order_id_required' };
  if (usingSqlite && db) {
    const row = db.prepare('SELECT * FROM referral_redemptions WHERE order_id = ? LIMIT 1').get(oid);
    if (!row) return { ok: true, clawedBack: false, reason: 'no_redemption' };
    if (row.payout_status === 'clawed_back' || row.payout_status === 'clawback_owed') {
      return { ok: true, clawedBack: true, duplicate: true, payoutUsd: row.payout_usd };
    }
    const next = row.payout_status === 'paid' ? 'clawback_owed' : 'clawed_back';
    db.prepare('UPDATE referral_redemptions SET payout_status = ? WHERE id = ?').run(next, row.id);
    return { ok: true, clawedBack: true, payoutStatus: next, payoutUsd: row.payout_usd };
  }
  const rec = memoryStore.redemptions.find((r) => String(r.orderId) === oid);
  if (!rec) return { ok: true, clawedBack: false, reason: 'no_redemption' };
  rec.payoutStatus = rec.payoutStatus === 'paid' ? 'clawback_owed' : 'clawed_back';
  return { ok: true, clawedBack: true, payoutStatus: rec.payoutStatus, payoutUsd: rec.payoutUsd };
}

function statsFor(email) {
  _init();
  const ownerEmail = String(email || '').trim().toLowerCase();
  if (usingSqlite && db) {
    const codes = db.prepare('SELECT * FROM referral_codes WHERE owner_email = ?').all(ownerEmail);
    if (codes.length === 0) return { ok: true, codes: [], redemptions: [], totals: { redemptions: 0, grossUsd: 0, payoutUsd: 0 } };
    const codeList = codes.map((c) => c.code);
    const placeholders = codeList.map(() => '?').join(',');
    const reds = db.prepare(`SELECT * FROM referral_redemptions WHERE code IN (${placeholders}) ORDER BY id DESC LIMIT 200`).all(...codeList);
    const totals = reds.reduce((acc, r) => { acc.redemptions += 1; acc.grossUsd += Number(r.amount_usd || 0); acc.payoutUsd += Number(r.payout_usd || 0); return acc; }, { redemptions: 0, grossUsd: 0, payoutUsd: 0 });
    totals.grossUsd = Math.round(totals.grossUsd * 100) / 100;
    totals.payoutUsd = Math.round(totals.payoutUsd * 100) / 100;
    return { ok: true, codes, redemptions: reds, totals };
  }
  const ownedCodes = memoryStore.codes.filter((c) => c.owner_email === ownerEmail);
  const codeSet = new Set(ownedCodes.map((c) => c.code));
  const reds = memoryStore.redemptions.filter((r) => codeSet.has(r.code));
  return { ok: true, codes: ownedCodes, redemptions: reds, totals: { redemptions: reds.length, grossUsd: 0, payoutUsd: 0 } };
}

function globalStats() {
  _init();
  if (usingSqlite && db) {
    const codes = db.prepare('SELECT COUNT(*) AS n FROM referral_codes WHERE active = 1').get();
    const reds = db.prepare('SELECT COUNT(*) AS n, COALESCE(SUM(amount_usd),0) AS gross, COALESCE(SUM(payout_usd),0) AS payout FROM referral_redemptions').get();
    const pending = db.prepare(`SELECT COUNT(*) AS n, COALESCE(SUM(payout_usd),0) AS owed FROM referral_redemptions WHERE payout_status = 'pending'`).get();
    return {
      ok: true,
      codesActive: codes ? codes.n : 0,
      redemptions: reds ? reds.n : 0,
      grossReferredUsd: reds ? Math.round((reds.gross || 0) * 100) / 100 : 0,
      payoutOwedUsd: pending ? Math.round((pending.owed || 0) * 100) / 100 : 0,
      pendingPayouts: pending ? pending.n : 0,
      source: 'referrals.sqlite (real, no Math.random)',
    };
  }
  const pendingMem = memoryStore.redemptions.filter((r) => r.payoutStatus === 'pending');
  return {
    ok: true,
    codesActive: memoryStore.codes.filter((c) => c.active).length,
    redemptions: memoryStore.redemptions.length,
    grossReferredUsd: 0,
    payoutOwedUsd: Math.round(pendingMem.reduce((s, r) => s + Number(r.payoutUsd || 0), 0) * 100) / 100,
    pendingPayouts: pendingMem.length,
    source: 'memory fallback',
  };
}

/**
 * Phase 4 — affiliate payout ledger (honesty: ledger-only).
 * Operator sends real BTC off-platform, then marks paid with the chain txid.
 * Never invents a broadcast / never claims auto-payout without a wallet signer.
 */
function listPendingPayouts(limit) {
  _init();
  const lim = Math.max(1, Math.min(500, Number(limit) || 100));
  if (usingSqlite && db) {
    const rows = db.prepare(
      `SELECT id, code, referred_email, order_id, amount_usd, payout_usd, payout_status, payout_btc_txid, redeemed_at
       FROM referral_redemptions WHERE payout_status = 'pending' ORDER BY id ASC LIMIT ?`
    ).all(lim);
    return { ok: true, pending: rows, count: rows.length, honesty: 'ledger_only_manual_btc' };
  }
  const pending = memoryStore.redemptions
    .filter((r) => r.payoutStatus === 'pending')
    .slice(0, lim);
  return { ok: true, pending, count: pending.length, honesty: 'ledger_only_manual_btc' };
}

function markPaid(id, opts) {
  _init();
  const txid = String((opts && (opts.txid || opts.payoutBtcTxid)) || '').trim().slice(0, 128);
  if (!txid || txid.length < 8) throw new Error('txid_required');
  const rid = Number(id);
  if (!Number.isFinite(rid) || rid < 1) throw new Error('invalid_id');
  if (usingSqlite && db) {
    const row = db.prepare('SELECT * FROM referral_redemptions WHERE id = ?').get(rid);
    if (!row) throw new Error('not_found');
    if (row.payout_status === 'paid') {
      return { ok: true, id: row.id, payoutStatus: 'paid', payout_btc_txid: row.payout_btc_txid, duplicate: true, honesty: 'ledger_only_manual_btc' };
    }
    db.prepare(`UPDATE referral_redemptions SET payout_status = 'paid', payout_btc_txid = ? WHERE id = ?`).run(txid, rid);
    return { ok: true, id: rid, payoutStatus: 'paid', payout_btc_txid: txid, honesty: 'ledger_only_manual_btc' };
  }
  const rec = memoryStore.redemptions.find((r) => r.id === rid);
  if (!rec) throw new Error('not_found');
  if (rec.payoutStatus === 'paid') return { ok: true, ...rec, duplicate: true, honesty: 'ledger_only_manual_btc' };
  rec.payoutStatus = 'paid';
  rec.payoutBtcTxid = txid;
  return { ok: true, ...rec, honesty: 'ledger_only_manual_btc' };
}

function publicProofs(code) {
  _init();
  const clean = String(code || '').trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '').slice(0, 32);
  const chainNote = 'This page does not query the Bitcoin network. The txid is the value stored after a manual send. This page does not broadcast a transaction.';
  const emptyNote = 'No on-chain payout proof is stored. The owner settles manually. A txid appears only after one is recorded.';
  const row = clean.length >= 3 ? lookupCode(clean) : null;
  if (!row) {
    return { ok: true, found: false, code: clean, redemptions: 0, payoutOwedUsd: 0, proofs: [], note: 'No code is stored under that name. ' + emptyNote };
  }
  let rows = [];
  if (usingSqlite && db) {
    rows = db.prepare(
      'SELECT id, payout_usd, payout_status, payout_btc_txid FROM referral_redemptions WHERE code = ? ORDER BY id DESC LIMIT 50'
    ).all(row.code);
  } else {
    rows = memoryStore.redemptions.filter((item) => item.code === row.code).map((item) => ({
      id: item.id,
      payout_usd: item.payoutUsd,
      payout_status: item.payoutStatus,
      payout_btc_txid: item.payoutBtcTxid || null,
    }));
  }
  const proofs = rows
    .filter((item) => item.payout_btc_txid && String(item.payout_btc_txid).length >= 8)
    .map((item) => ({
      redemptionId: item.id,
      payoutUsd: Math.round(Number(item.payout_usd || 0) * 100) / 100,
      txid: String(item.payout_btc_txid),
    }));
  const owed = rows
    .filter((item) => item.payout_status === 'pending')
    .reduce((sum, item) => sum + Number(item.payout_usd || 0), 0);
  return {
    ok: true,
    found: true,
    code: row.code,
    discountPct: row.discount_pct,
    payoutPct: row.payout_pct,
    redemptions: rows.length,
    payoutOwedUsd: Math.round(owed * 100) / 100,
    proofs,
    note: proofs.length ? chainNote : emptyNote,
  };
}

/** Read-only: one redemption by order id (ARP/1.0 receipt issuance). */
function redemptionByOrderId(orderId) {
  _init();
  const oid = String(orderId || '');
  if (!oid) return null;
  if (usingSqlite && db) {
    const row = db.prepare('SELECT * FROM referral_redemptions WHERE order_id = ? LIMIT 1').get(oid);
    if (!row) return null;
    return {
      id: row.id, code: row.code, referredEmail: row.referred_email, orderId: row.order_id,
      amountUsd: row.amount_usd, payoutUsd: row.payout_usd, payoutStatus: row.payout_status,
      payoutBtcTxid: row.payout_btc_txid || null, redeemedAt: row.redeemed_at,
    };
  }
  const rec = memoryStore.redemptions.find((r) => String(r.orderId) === oid);
  return rec ? Object.assign({}, rec) : null;
}

/** Read-only: redemptions in ledger order (ARP/1.0 hash-chain computation). */
function listRedemptions(limit) {
  _init();
  const lim = Math.max(1, Math.min(1000, Number(limit) || 500));
  if (usingSqlite && db) {
    return db.prepare('SELECT * FROM referral_redemptions ORDER BY id ASC LIMIT ?').all(lim)
      .map((row) => ({
        id: row.id, code: row.code, referredEmail: row.referred_email, orderId: row.order_id,
        amountUsd: row.amount_usd, payoutUsd: row.payout_usd, payoutStatus: row.payout_status,
        payoutBtcTxid: row.payout_btc_txid || null, redeemedAt: row.redeemed_at,
      }));
  }
  return memoryStore.redemptions.slice(0, lim).map((r) => Object.assign({}, r));
}

function _resetForTests() {
  _init();
  if (usingSqlite && db) { db.exec('DELETE FROM referral_redemptions; DELETE FROM referral_codes;'); }
  memoryStore = { codes: [], redemptions: [] };
}

module.exports = {
  getOrCreateCode, lookupCode, ensureTrackedCode, claimTrackedCode, recordRedemption, clawbackRedemption,
  redemptionByOrderId, listRedemptions,
  statsFor, globalStats, listPendingPayouts, markPaid, publicProofs, _resetForTests,
  DEFAULT_PAYOUT_PCT, DEFAULT_DISCOUNT_PCT, REFERRAL_TERMS_LABEL,
};
