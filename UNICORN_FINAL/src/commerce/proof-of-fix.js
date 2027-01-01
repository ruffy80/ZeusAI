'use strict';

/**
 * Signed Proof-of-Fix Receipts — POF/1.0
 *
 * An Ed25519 attestation that a specific audit gap was fixed, issued only
 * from measured before/after evidence (dated audit records / rescan).
 * Reuses the existing witness signer (modules/witness/signer) — the same
 * key published at /witness.json — so third parties and agents can verify
 * a receipt offline with the embedded public key, or POST it to
 * /witness/proof-of-fix/verify.
 *
 * Honesty contract: a receipt is issued only when the caller supplies
 * before/after evidence. Without a rescan, callers render the unsigned
 * template (templateLines) labelled "not yet issued" — never a signature
 * over an unmeasured fix.
 */

const crypto = require('crypto');

const PROTOCOL = 'POF/1.0';
const VERIFY_URL = 'https://zeusai.pro/witness/proof-of-fix/verify';

function evidenceHash(evidence) {
  const text = typeof evidence === 'string' ? evidence : JSON.stringify(evidence || '');
  return crypto.createHash('sha256').update(String(text)).digest('hex');
}

function signer() {
  return require('../../modules/witness/signer');
}

/**
 * Issue a signed receipt. `before`/`after` are evidence objects or strings
 * (e.g. audit check records); only their SHA-256 hashes enter the payload.
 * Returns null when required evidence is missing — no receipt, no claim.
 */
function issueReceipt(input) {
  const opts = input || {};
  const domain = String(opts.domain || '').trim().toLowerCase();
  const gapId = String(opts.gapId || '').trim();
  if (!domain || !gapId || opts.before == null || opts.after == null) return null;
  if (evidenceHash(opts.before) === evidenceHash(opts.after)) return null; // unchanged evidence: never sign
  const payload = {
    type: 'proof-of-fix',
    protocol: PROTOCOL,
    domain,
    gapId,
    beforeHash: evidenceHash(opts.before),
    afterHash: evidenceHash(opts.after),
    rescanScore: Number.isFinite(Number(opts.rescanScore)) && opts.rescanScore != null
      ? Number(opts.rescanScore) : null,
    orderId: opts.orderId ? String(opts.orderId) : null,
    serviceId: opts.serviceId ? String(opts.serviceId) : null,
    issuedAt: opts.issuedAt || new Date().toISOString(),
    iat: Math.floor(Date.now() / 1000),
    exp: Math.floor(Date.now() / 1000) + 365 * 24 * 3600,
    jti: 'pof_' + crypto.randomBytes(9).toString('hex'),
    verifyUrl: VERIFY_URL,
  };
  const signed = signer().signContract(payload);
  return {
    payload: signed.payload,
    signature: signed.signature,
    pubkey: signed.pubkey,
    kid: signed.kid,
    signed_at: signed.signed_at,
    algorithm: 'Ed25519',
  };
}

/** Verify a receipt's signature and required fields. Tampering fails. */
function verifyReceipt(receipt) {
  if (receipt && typeof receipt === 'object' && receipt.receipt && !receipt.payload) receipt = receipt.receipt;
  if (!receipt || typeof receipt !== 'object') return { ok: false, reason: 'missing_receipt' };
  const p = receipt.payload || {};
  if (p.type !== 'proof-of-fix' || p.protocol !== PROTOCOL) return { ok: false, reason: 'wrong_type' };
  if (!p.domain || !p.gapId || !p.beforeHash || !p.afterHash || !p.issuedAt) {
    return { ok: false, reason: 'missing_fields' };
  }
  if (p.beforeHash === p.afterHash) return { ok: false, reason: 'evidence_unchanged' };
  if (p.exp != null && !(Number(p.exp) > Math.floor(Date.now() / 1000))) return { ok: false, reason: 'expired' };
  if (p.issuedAt && Date.parse(p.issuedAt) > Date.now() + 5 * 60 * 1000) return { ok: false, reason: 'future_issued_at' };
  const ok = signer().verifyContract(receipt);
  return ok
    ? { ok: true, domain: p.domain, gapId: p.gapId, rescanScore: p.rescanScore, issuedAt: p.issuedAt }
    : { ok: false, reason: 'bad_signature' };
}

/** Markdown block embedding a signed receipt in a deliverable. */
function receiptLines(receipt) {
  return [
    'Signed Proof-of-Fix Receipt (Ed25519, ' + PROTOCOL + ') — verify offline with the embedded public key or POST this JSON to ' + VERIFY_URL + ' :',
    '',
    '```json',
    JSON.stringify(receipt, null, 2),
    '```',
  ];
}

/** Unsigned template shown before a rescan exists. Never a claim. */
function templateLines(domain) {
  return [
    'Signed Proof-of-Fix Receipts: not yet issued for ' + (domain || 'this domain')
      + '. After the verification rescan shows a gap flipped from FAIL to PASS, a signed Ed25519 receipt is issued per fixed gap containing domain, gap id, before/after evidence hashes, rescan score and timestamp, verifiable by third parties and agents at ' + VERIFY_URL + '. No receipt is signed over an unmeasured fix.',
  ];
}

/** Public documentation/status for the verify endpoint (GET). No receipt
 *  is fabricated here: this only describes how to verify a real one. */
function verifyDocs() {
  return {
    ok: true,
    protocol: PROTOCOL,
    service: 'Signed Proof-of-Fix Receipts',
    verifyUrl: VERIFY_URL,
    method: 'POST',
    contentType: 'application/json',
    description: 'Verify an Ed25519 Signed Proof-of-Fix Receipt (POF/1.0) attesting that a specific audit gap flipped from FAIL to PASS on a measured rescan. Receipts are issued only from before/after evidence; unsigned templates are labelled not yet issued.',
    request: {
      receipt: '{ payload: { type: "proof-of-fix", protocol: "POF/1.0", domain, gapId, beforeHash, afterHash, rescanScore, issuedAt, verifyUrl }, signature, pubkey, signed_at, algorithm: "Ed25519" }',
      note: 'POST the receipt object directly, or wrapped as { "receipt": { ... } }.',
    },
    responses: {
      valid: { ok: true, domain: '<domain>', gapId: '<gapId>', rescanScore: '<number|null>', issuedAt: '<ISO timestamp>' },
      invalid: { ok: false, reason: 'missing_receipt | wrong_type | missing_fields | evidence_unchanged | bad_signature | invalid_receipt' },
    },
    publicKey: 'https://zeusai.pro/witness.json',
    nextStep: {
      label: 'Check your own site free',
      url: 'https://zeusai.pro/tools/ai-readiness-audit',
      note: 'Run the free 12-point AI-Readiness scan on your own domain; measured gaps are what Proof-of-Fix receipts are issued against.',
    },
    issuedBy: ['instant-dfy-fix-starter', 'instant-dfy-fix-growth', 'instant-dfy-fix-scale', 'instant-agency-audit-5', 'instant-agency-audit-20', 'instant-agency-audit-50', 'instant-citation-monitor-starter', 'instant-citation-monitor-growth', 'instant-citation-monitor-scale', 'instant-website-audit-monitor'],
  };
}

module.exports = {
  PROTOCOL,
  VERIFY_URL,
  verifyDocs,
  evidenceHash,
  issueReceipt,
  verifyReceipt,
  receiptLines,
  templateLines,
};
