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
    verifyUrl: VERIFY_URL,
  };
  const signed = signer().signContract(payload);
  return {
    payload: signed.payload,
    signature: signed.signature,
    pubkey: signed.pubkey,
    signed_at: signed.signed_at,
    algorithm: 'Ed25519',
  };
}

/** Verify a receipt's signature and required fields. Tampering fails. */
function verifyReceipt(receipt) {
  if (!receipt || typeof receipt !== 'object') return { ok: false, reason: 'missing_receipt' };
  const p = receipt.payload || {};
  if (p.type !== 'proof-of-fix' || p.protocol !== PROTOCOL) return { ok: false, reason: 'wrong_type' };
  if (!p.domain || !p.gapId || !p.beforeHash || !p.afterHash || !p.issuedAt) {
    return { ok: false, reason: 'missing_fields' };
  }
  if (p.beforeHash === p.afterHash) return { ok: false, reason: 'evidence_unchanged' };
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

module.exports = {
  PROTOCOL,
  VERIFY_URL,
  evidenceHash,
  issueReceipt,
  verifyReceipt,
  receiptLines,
  templateLines,
};
