// =====================================================================
// OWNERSHIP: Acest fișier este proprietatea exclusivă a lui Vladoi Ionut
// Email: vladoi_ionut@yahoo.com
// BTC Address: bc1q4f7e66z87mdfj56kz0dj5hvcnpmh0qh4wuv22e
// Module: ZeusAI Verifiable Academy — Ed25519 Signed Certificates
// Reuses existing witness signer & witness_contracts SQLite table
// =====================================================================

'use strict';

const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const { signContract, verifyContract, publicKeyBase64 } = require('../witness/signer');
const { LEGAL_DISCLAIMER } = require('./lessons');

function witnessDbPath() {
  return process.env.WITNESS_DB || path.join(process.env.SNM_STATE_DIR || '/opt/zeusai/state', 'witness_contracts.sqlite');
}

function openWitnessDb() {
  const Database = require('better-sqlite3');
  const p = witnessDbPath();
  fs.mkdirSync(path.dirname(p), { recursive: true });
  const db = new Database(p);
  db.exec(`CREATE TABLE IF NOT EXISTS witness_contracts (
    id TEXT PRIMARY KEY,
    query_text TEXT NOT NULL,
    clicks INTEGER NOT NULL DEFAULT 0,
    impressions INTEGER NOT NULL DEFAULT 0,
    offer_id TEXT,
    shelf_price_btc REAL,
    shelf_price_usd REAL,
    delivery_file_hash TEXT,
    delivery_file_url TEXT,
    gsc_date TEXT NOT NULL,
    signed_at TEXT NOT NULL,
    signature TEXT NOT NULL,
    pubkey TEXT NOT NULL,
    contract_json TEXT NOT NULL,
    UNIQUE(query_text, gsc_date)
  )`);
  db.exec(`CREATE TABLE IF NOT EXISTS academy_certificates (
    id TEXT PRIMARY KEY,
    user_email TEXT NOT NULL,
    campus TEXT NOT NULL,
    lesson TEXT NOT NULL,
    completed_at TEXT NOT NULL,
    content_hash TEXT NOT NULL,
    signature TEXT NOT NULL,
    pubkey TEXT NOT NULL,
    signed_at TEXT NOT NULL,
    payload_json TEXT NOT NULL
  )`);
  return db;
}

function maskEmail(email) {
  const clean = String(email || '').trim().toLowerCase();
  const parts = clean.split('@');
  if (parts.length !== 2) return 'member';
  const local = parts[0];
  const shown = local.length <= 2 ? local[0] || 'm' : local.slice(0, 2);
  return shown + '***@' + parts[1];
}

function issueCertificate({ user_email, campus, lesson, content = '' }) {
  const cleanEmail = String(user_email || '').trim().toLowerCase();
  const cleanCampus = String(campus || '').trim();
  const cleanLesson = String(lesson || '').trim();
  if (!cleanEmail || !cleanCampus || !cleanLesson) {
    return { ok: false, error: 'user_email_campus_and_lesson_required' };
  }

  const completedAt = new Date().toISOString();
  const contentHash = crypto
    .createHash('sha256')
    .update(String(content || `${cleanCampus}:${cleanLesson}:${completedAt}`), 'utf8')
    .digest('hex');

  const id = 'acad_' + crypto
    .createHash('sha256')
    .update(`${cleanEmail}|${cleanCampus}|${cleanLesson}|${completedAt}`)
    .digest('hex')
    .slice(0, 16);

  const payload = {
    type: 'academy_certificate',
    certificate_id: id,
    user_email: maskEmail(cleanEmail),
    user_email_sha256: crypto.createHash('sha256').update(cleanEmail).digest('hex'),
    campus: cleanCampus,
    lesson: cleanLesson,
    completed_at: completedAt,
    content_hash: contentHash,
    disclaimer: LEGAL_DISCLAIMER,
  };

  const signed = signContract(payload);
  const db = openWitnessDb();
  try {
    db.prepare(`INSERT OR REPLACE INTO witness_contracts
      (id, query_text, clicks, impressions, offer_id, shelf_price_btc, shelf_price_usd,
       delivery_file_hash, delivery_file_url, gsc_date, signed_at, signature, pubkey, contract_json)
      VALUES (?, ?, 0, 0, ?, NULL, NULL, ?, ?, ?, ?, ?, ?, ?)`)
      .run(
        id,
        `academy:${cleanCampus}:${cleanLesson}:${id}`,
        `academy-${cleanCampus}`,
        contentHash,
        `/api/academy/certificate/${id}`,
        completedAt.slice(0, 10),
        signed.signed_at,
        signed.signature,
        signed.pubkey,
        JSON.stringify(payload)
      );

    db.prepare(`INSERT OR REPLACE INTO academy_certificates
      (id, user_email, campus, lesson, completed_at, content_hash, signature, pubkey, signed_at, payload_json)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`)
      .run(
        id,
        maskEmail(cleanEmail),
        cleanCampus,
        cleanLesson,
        completedAt,
        contentHash,
        signed.signature,
        signed.pubkey,
        signed.signed_at,
        JSON.stringify(payload)
      );
  } finally {
    db.close();
  }

  return {
    ok: true,
    id,
    certificate_url: `/witness/${id}`,
    api_url: `/api/academy/certificate/${id}`,
    payload,
    signature: signed.signature,
    pubkey: signed.pubkey,
    signed_at: signed.signed_at,
    verified: verifyContract(signed),
  };
}

function getCertificate(id) {
  const cleanId = String(id || '').trim();
  if (!cleanId) return null;
  const db = openWitnessDb();
  try {
    const row = db.prepare('SELECT * FROM academy_certificates WHERE id = ?').get(cleanId);
    if (!row) return null;
    const payload = JSON.parse(row.payload_json);
    const signed = {
      payload,
      signature: row.signature,
      pubkey: row.pubkey,
      signed_at: row.signed_at,
    };
    return {
      ok: true,
      id: row.id,
      certificate_url: `/witness/${row.id}`,
      payload,
      signature: row.signature,
      pubkey: row.pubkey,
      signed_at: row.signed_at,
      verified: verifyContract(signed),
    };
  } finally {
    db.close();
  }
}

function getLeaderboard() {
  const db = openWitnessDb();
  try {
    const countRow = db.prepare('SELECT COUNT(*) AS total FROM academy_certificates').get();
    const total = Number(countRow && countRow.total || 0);
    const recent = db.prepare(
      'SELECT id, user_email, campus, lesson, completed_at, content_hash FROM academy_certificates ORDER BY completed_at DESC LIMIT 20'
    ).all();
    const byCampus = db.prepare(
      'SELECT campus, COUNT(*) AS count FROM academy_certificates GROUP BY campus ORDER BY count DESC'
    ).all();
    return {
      ok: true,
      total_certificates_issued: total,
      honest_empty_message: total === 0 ? '0 certificates issued — be the first.' : null,
      by_campus: byCampus,
      recent_certificates: recent.map((r) => ({
        id: r.id,
        member: r.user_email,
        campus: r.campus,
        lesson: r.lesson,
        completed_at: r.completed_at,
        content_hash: r.content_hash,
        verify_url: `/witness/${r.id}`,
      })),
      pubkey: publicKeyBase64(),
      generated_at: new Date().toISOString(),
    };
  } finally {
    db.close();
  }
}

function notarizeTradeThesis({ author = 'anonymous', asset, direction, entry, stop, target = '', rationale = '' }) {
  const cleanAsset = String(asset || '').trim().toUpperCase().slice(0, 32);
  const cleanDir = /^(long|short|neutral)$/i.test(String(direction || '').trim())
    ? String(direction).trim().toUpperCase()
    : 'LONG';
  const cleanEntry = Number(entry);
  const cleanStop = Number(stop);
  if (!cleanAsset || !Number.isFinite(cleanEntry) || !Number.isFinite(cleanStop) || cleanEntry <= 0 || cleanStop <= 0 || cleanEntry === cleanStop) {
    return { ok: false, error: 'valid_asset_entry_and_stop_required' };
  }

  const notarizedAt = new Date().toISOString();
  const cleanAuthor = String(author || 'trader').trim().replace(/[^a-zA-Z0-9._@-]/g, '').slice(0, 48) || 'trader';
  const cleanTarget = Number.isFinite(Number(target)) && Number(target) > 0 ? Number(target) : null;
  const cleanRationale = String(rationale || '').trim().slice(0, 400);
  const riskPctDistance = Number(((Math.abs(cleanEntry - cleanStop) / cleanEntry) * 100).toFixed(2));
  const rrRatio = cleanTarget ? Number((Math.abs(cleanTarget - cleanEntry) / Math.abs(cleanEntry - cleanStop)).toFixed(2)) : null;

  const contentHash = crypto
    .createHash('sha256')
    .update(`${cleanAuthor}|${cleanAsset}|${cleanDir}|${cleanEntry}|${cleanStop}|${cleanTarget || ''}|${cleanRationale}|${notarizedAt}`, 'utf8')
    .digest('hex');

  const id = 'thesis_' + contentHash.slice(0, 16);
  const payload = {
    type: 'academy_pretrade_thesis_notary',
    thesis_id: id,
    author: cleanAuthor,
    asset: cleanAsset,
    direction: cleanDir,
    planned_entry: cleanEntry,
    invalidation_stop: cleanStop,
    target_price: cleanTarget,
    stop_distance_pct: riskPctDistance,
    reward_to_risk_ratio: rrRatio,
    rationale_sha256: crypto.createHash('sha256').update(cleanRationale, 'utf8').digest('hex'),
    content_hash: contentHash,
    notarized_at: notarizedAt,
    not_financial_advice: true,
    disclaimer: LEGAL_DISCLAIMER,
  };

  const signed = signContract(payload);
  const db = openWitnessDb();
  try {
    db.prepare(`INSERT OR REPLACE INTO witness_contracts
      (id, query_text, clicks, impressions, offer_id, shelf_price_btc, shelf_price_usd,
       delivery_file_hash, delivery_file_url, gsc_date, signed_at, signature, pubkey, contract_json)
      VALUES (?, ?, 0, 0, ?, NULL, NULL, ?, ?, ?, ?, ?, ?, ?)`)
      .run(
        id,
        `thesis:${cleanAsset}:${cleanDir}:${id}`,
        'academy-thesis-notary',
        contentHash,
        `/witness/${id}`,
        notarizedAt.slice(0, 10),
        signed.signed_at,
        signed.signature,
        signed.pubkey,
        JSON.stringify(payload)
      );
  } finally {
    db.close();
  }

  return {
    ok: true,
    id,
    witness_url: `/witness/${id}`,
    payload,
    signature: signed.signature,
    pubkey: signed.pubkey,
    signed_at: signed.signed_at,
    verified: verifyContract(signed),
    disclaimer: LEGAL_DISCLAIMER,
  };
}

function submitProofOfExecution({ handle, campus, artifactUrl, summary = '' }) {
  const cleanHandle = String(handle || '').trim().replace(/[^a-zA-Z0-9._@-]/g, '').slice(0, 48);
  const cleanCampus = String(campus || '').trim().slice(0, 64);
  const cleanUrl = String(artifactUrl || '').trim().slice(0, 300);
  if (!cleanHandle || !cleanCampus || !/^https?:\/\/[^\s]+$/i.test(cleanUrl)) {
    return { ok: false, error: 'valid_handle_campus_and_https_artifact_url_required' };
  }
  const cleanSummary = String(summary || '').trim().slice(0, 400);
  const submittedAt = new Date().toISOString();
  const contentHash = crypto
    .createHash('sha256')
    .update(`${cleanHandle}|${cleanCampus}|${cleanUrl}|${cleanSummary}|${submittedAt}`, 'utf8')
    .digest('hex');
  const id = 'exec_' + contentHash.slice(0, 16);
  const payload = {
    type: 'academy_proof_of_execution',
    credential_id: id,
    builder_handle: cleanHandle,
    campus: cleanCampus,
    artifact_url: cleanUrl,
    summary_sha256: crypto.createHash('sha256').update(cleanSummary, 'utf8').digest('hex'),
    content_hash: contentHash,
    submitted_at: submittedAt,
    disclaimer: LEGAL_DISCLAIMER,
  };
  const signed = signContract(payload);
  const db = openWitnessDb();
  try {
    db.prepare(`INSERT OR REPLACE INTO witness_contracts
      (id, query_text, clicks, impressions, offer_id, shelf_price_btc, shelf_price_usd,
       delivery_file_hash, delivery_file_url, gsc_date, signed_at, signature, pubkey, contract_json)
      VALUES (?, ?, 0, 0, ?, NULL, NULL, ?, ?, ?, ?, ?, ?, ?)`)
      .run(
        id,
        `exec:${cleanCampus}:${cleanHandle}:${id}`,
        `academy-exec-${cleanCampus}`,
        contentHash,
        `/witness/${id}`,
        submittedAt.slice(0, 10),
        signed.signed_at,
        signed.signature,
        signed.pubkey,
        JSON.stringify(payload)
      );
  } finally {
    db.close();
  }
  return {
    ok: true,
    id,
    witness_url: `/witness/${id}`,
    payload,
    signature: signed.signature,
    pubkey: signed.pubkey,
    signed_at: signed.signed_at,
    verified: verifyContract(signed),
    disclaimer: LEGAL_DISCLAIMER,
  };
}

module.exports = {
  issueCertificate,
  getCertificate,
  getLeaderboard,
  notarizeTradeThesis,
  submitProofOfExecution,
  verifyCertificate: verifyContract,
  publicKeyBase64,
};
