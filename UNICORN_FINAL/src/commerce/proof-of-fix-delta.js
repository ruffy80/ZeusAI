'use strict';

/**
 * Public agent-verifiable Proof-of-Fix DELTA receipts — POF-Δ (POFD/1.0)
 *
 * POF/1.0 (./proof-of-fix) attests, per gap, that before/after evidence
 * hashes differ. POF-Δ attests a measured TRANSITION for a whole repair:
 * one Ed25519-signed, hash-chained receipt that cryptographically binds
 * three measured facts —
 *
 *   1. the BEFORE scan (the ACME audit record, anchored by its own
 *      witness-signed scanProof sha256 when present),
 *   2. the DELIVERED fix bundle (its sha256 manifest), and
 *   3. the AFTER re-scan (same anchoring),
 *
 * with the explicit per-check delta (fail -> pass, pass -> fail, ...) and
 * the score delta computed from those two scans. Receipts are published
 * for third-party verification: GET /api/proof-of-fix/<receiptId>, the
 * issuer key at /.well-known/jwks.json, and the MCP resource template
 * zeus://proof-of-fix/{domain}. Any agent can verify a receipt offline
 * against the JWKS without an account and without trusting our word.
 *
 * Honesty contract (same rule as CAPWATCH/DFYWATCH + POF/1.0):
 *   - a receipt is issued ONLY on measured flips (at least one check
 *     that was FAIL in the before scan and is PASS in the after scan);
 *     an install signal alone never issues anything;
 *   - issuance is refused when the bundle manifest hash is missing,
 *     when either scan lacks per-check data, or when a caller-declared
 *     delta does not equal the delta measured from the two scans;
 *   - receipts carry no expiry: a delta proof is a historical fact, and
 *     an expired proof would become unverifiable history. (POF/1.0
 *     receipts expire; POF-Δ deliberately does not — see README.)
 *
 * The chain is per issuer (this store): every payload carries
 * prevReceiptHash + chainIndex; any later edit to a stored record
 * breaks both its own receiptHash and the next record's link.
 */

const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

const PROTOCOL = 'POFD/1.0';
const FORMAT = 'proof-of-fix-delta/1.0';
const PUBLIC_ORIGIN = 'https://zeusai.pro';
const JWKS_URL = PUBLIC_ORIGIN + '/.well-known/jwks.json';

/* ------------------------------------------------------------------ */
/* Store (append-only JSONL, same layout discipline as CAPWATCH).     */
/* ------------------------------------------------------------------ */

function storeDir() {
  if (process.env.POF_DELTA_DIR) return process.env.POF_DELTA_DIR;
  if (process.env.ZEUS_STATE_DIR) return path.join(process.env.ZEUS_STATE_DIR, 'proof-of-fix-delta');
  if (process.env.ACME_DATA_DIR) return path.join(process.env.ACME_DATA_DIR, '..', 'proof-of-fix-delta');
  return path.join(__dirname, '..', '..', 'data', 'proof-of-fix-delta');
}

function receiptsFile() { return path.join(storeDir(), 'receipts.jsonl'); }

function ensureStore() { fs.mkdirSync(storeDir(), { recursive: true }); }

function signer() { return require('../../modules/witness/signer'); }

function sha256(text) { return crypto.createHash('sha256').update(String(text), 'utf8').digest('hex'); }

function normalizeDomain(input) {
  return String(input || '').trim().toLowerCase()
    .replace(/^https?:\/\//, '').replace(/\/.*$/, '').replace(/\.$/, '');
}

function readReceipts() {
  try {
    return fs.readFileSync(receiptsFile(), 'utf8').split('\n').filter(Boolean)
      .map((line) => { try { return JSON.parse(line); } catch (_) { return null; } })
      .filter(Boolean);
  } catch (_) { return []; }
}

/* ------------------------------------------------------------------ */
/* Measured delta computation.                                        */
/* ------------------------------------------------------------------ */

/** Per-check status map from an ACME audit record. Returns null when
 *  the record carries no per-check data (legacy compact records) —
 *  a delta cannot be measured from gap lists alone. */
function checkStatusMap(audit) {
  if (!audit || !Array.isArray(audit.checks) || audit.checks.length === 0) return null;
  const map = new Map();
  for (const c of audit.checks) {
    if (!c || !c.id) continue;
    map.set(String(c.id), c.pass ? 'pass' : 'fail');
  }
  return map.size ? map : null;
}

/** Changed checks only: [{check, before, after}] sorted by check id,
 *  plus the fail->pass subset (the flips a receipt may attest). */
function computeDeltas(beforeAudit, afterAudit) {
  const before = checkStatusMap(beforeAudit);
  const after = checkStatusMap(afterAudit);
  if (!before || !after) return null;
  const ids = Array.from(new Set([...before.keys(), ...after.keys()])).sort();
  const deltas = [];
  const flips = [];
  for (const id of ids) {
    const b = before.has(id) ? before.get(id) : 'absent';
    const a = after.has(id) ? after.get(id) : 'absent';
    if (b === a) continue;
    deltas.push({ check: id, before: b, after: a });
    if (b === 'fail' && a === 'pass') flips.push(id);
  }
  return { deltas, flips };
}

/** Anchor for one scan: the scan's own witness-signed scanProof hash
 *  when the record carries one (current ACME format), plus a hash of
 *  the exact record the watcher held. */
function scanRef(audit) {
  if (!audit) return null;
  const proof = audit.scanProof || null;
  return {
    host: normalizeDomain(audit.host || audit.domain || ''),
    scannedAt: audit.scannedAt || null,
    score: Number.isFinite(Number(audit.score)) && audit.score != null ? Number(audit.score) : null,
    scanSha256: proof && proof.sha256 ? String(proof.sha256) : null,
    scanSigned: !!(proof && proof.signature && proof.signature.signature),
    scanKid: proof && proof.signature && proof.signature.kid ? String(proof.signature.kid) : null,
    recordSha256: sha256(signer().canonical(audit)),
  };
}

function receiptHashOf(payload) {
  const core = Object.assign({}, payload);
  delete core.receiptHash;
  return sha256(signer().canonical(core));
}

function sameDeltaSet(a, b) {
  if (!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length) return false;
  const norm = (list) => list.map((d) => String(d && d.check) + ':' + String(d && d.before) + '->' + String(d && d.after)).sort();
  const na = norm(a); const nb = norm(b);
  return na.every((v, i) => v === nb[i]);
}

/* ------------------------------------------------------------------ */
/* Issuance. Returns the signed record, or null when refused (the    */
/* POF/1.0 house pattern — no receipt, no claim).                     */
/* ------------------------------------------------------------------ */

function issueDeltaReceipt(input) {
  const opts = input || {};
  const domain = normalizeDomain(opts.domain || (opts.beforeAudit && (opts.beforeAudit.host || opts.beforeAudit.domain)));
  if (!domain) return null;
  const beforeAudit = opts.beforeAudit || null;
  const afterAudit = opts.afterAudit || null;
  if (!beforeAudit || !afterAudit) return null;

  const manifestSha256 = String(opts.bundleManifestSha256 || '').trim().toLowerCase();
  if (!/^[a-f0-9]{64}$/.test(manifestSha256)) return null; // no bundle anchor, no receipt

  const measured = computeDeltas(beforeAudit, afterAudit);
  if (!measured) return null; // per-check data missing on either scan
  if (measured.flips.length === 0) return null; // nothing measured as fixed

  // A caller-declared delta must equal the measured one, exactly.
  if (opts.declaredDeltas != null && !sameDeltaSet(opts.declaredDeltas, measured.deltas)) return null;

  // A watcher may scope the receipt to the gaps it just receipted via
  // POF/1.0; the scoped set must be exactly the measured flips.
  let flips = measured.flips;
  if (Array.isArray(opts.gapIds) && opts.gapIds.length) {
    const scoped = measured.flips.filter((id) => opts.gapIds.includes(id));
    if (scoped.length !== measured.flips.length) return null; // declared != measured
    flips = scoped;
  }

  ensureStore();
  const all = readReceipts();
  const prev = all.length ? all[all.length - 1] : null;
  const beforeRef = scanRef(beforeAudit);
  const afterRef = scanRef(afterAudit);
  const payload = {
    type: 'proof-of-fix-delta',
    protocol: PROTOCOL,
    format: FORMAT,
    receiptId: 'pofd_' + crypto.randomBytes(9).toString('hex'),
    domain,
    orderId: opts.orderId ? String(opts.orderId) : null,
    serviceId: opts.serviceId ? String(opts.serviceId) : null,
    enrollmentId: opts.enrollmentId ? String(opts.enrollmentId) : null,
    source: opts.source ? String(opts.source) : null,
    beforeScan: beforeRef,
    bundle: { manifestSha256 },
    afterScan: afterRef,
    scoreDelta: (beforeRef.score != null && afterRef.score != null) ? afterRef.score - beforeRef.score : null,
    deltas: measured.deltas,
    flips,
    prevReceiptHash: prev && prev.payload ? prev.payload.receiptHash : null,
    chainIndex: all.length,
    issuedAt: new Date().toISOString(),
    iat: Math.floor(Date.now() / 1000),
    verifyUrl: PUBLIC_ORIGIN + '/api/proof-of-fix/',
    jwksUrl: JWKS_URL,
  };
  payload.verifyUrl += payload.receiptId;
  payload.receiptHash = receiptHashOf(payload);

  const signed = signer().signContract(payload);
  const record = {
    payload: signed.payload,
    signature: signed.signature,
    pubkey: signed.pubkey,
    kid: signed.kid,
    signed_at: signed.signed_at,
    algorithm: 'Ed25519',
  };
  fs.appendFileSync(receiptsFile(), JSON.stringify(record) + '\n');
  return record;
}

/* ------------------------------------------------------------------ */
/* Verification (third-party method: JWKS + offline crypto).          */
/* ------------------------------------------------------------------ */

function rawPublicKeyBytes(pubkeyB64) {
  const der = Buffer.from(String(pubkeyB64 || ''), 'base64');
  return der.length > 32 ? der.slice(der.length - 32) : der;
}

function publicKeyFromJwk(jwk) {
  const raw = Buffer.from(String(jwk && jwk.x || ''), 'base64url');
  const der = Buffer.concat([Buffer.from('302a300506032b6570032100', 'hex'), raw]);
  return crypto.createPublicKey({ key: der, type: 'spki', format: 'der' });
}

/** The issuer key set in standard JWKS format (rotation-ready via kid;
 *  additional trusted keys come from the signer's rotation allowlist). */
function jwks() {
  const s = signer();
  const keys = s.trustedPublicKeys().map((b64) => ({
    kty: 'OKP',
    crv: 'Ed25519',
    x: rawPublicKeyBytes(b64).toString('base64url'),
    kid: s.keyId(b64),
    use: 'sig',
    alg: 'EdDSA',
  }));
  return { keys };
}

function verifySignatureWithJwks(record, jwksDoc) {
  try {
    const keys = (jwksDoc && Array.isArray(jwksDoc.keys)) ? jwksDoc.keys : [];
    const jwk = keys.find((k) => k && k.kid === record.kid) || null;
    if (!jwk) return false;
    const recRaw = rawPublicKeyBytes(record.pubkey);
    const jwkRaw = Buffer.from(String(jwk.x || ''), 'base64url');
    if (recRaw.length !== jwkRaw.length || !crypto.timingSafeEqual(recRaw, jwkRaw)) return false;
    const key = publicKeyFromJwk(jwk);
    return crypto.verify(null, Buffer.from(signer().canonical(record.payload)), key, Buffer.from(record.signature, 'base64'));
  } catch (_) { return false; }
}

/**
 * Verify a delta receipt. With opts.jwks, the signature is checked
 * against that JWKS (the true offline third-party path); without it,
 * the signer's pinned server-side verification is used. When
 * opts.beforeAudit / opts.afterAudit are supplied, the declared delta
 * is recomputed from the scans and must match exactly.
 */
function verifyDeltaReceipt(record, opts) {
  const options = opts || {};
  if (record && typeof record === 'object' && record.receipt && !record.payload) record = record.receipt;
  if (!record || typeof record !== 'object' || !record.payload) return { ok: false, reason: 'missing_receipt' };
  const p = record.payload;
  if (p.type !== 'proof-of-fix-delta' || p.protocol !== PROTOCOL || p.format !== FORMAT) {
    return { ok: false, reason: 'wrong_type' };
  }
  if (!p.domain || !p.receiptId || !p.receiptHash || !p.beforeScan || !p.afterScan
    || !p.bundle || !/^[a-f0-9]{64}$/.test(String(p.bundle.manifestSha256 || ''))
    || !Array.isArray(p.deltas) || !Array.isArray(p.flips) || p.flips.length === 0) {
    return { ok: false, reason: 'missing_fields' };
  }
  if (receiptHashOf(p) !== p.receiptHash) return { ok: false, reason: 'receipt_hash_mismatch' };
  const sigOk = options.jwks ? verifySignatureWithJwks(record, options.jwks) : signer().verifyContract(record);
  if (!sigOk) return { ok: false, reason: 'bad_signature' };
  if (options.beforeAudit || options.afterAudit) {
    const measured = computeDeltas(options.beforeAudit, options.afterAudit);
    if (!measured || !sameDeltaSet(measured.deltas, p.deltas)) return { ok: false, reason: 'delta_mismatch' };
    const bRef = scanRef(options.beforeAudit); const aRef = scanRef(options.afterAudit);
    if (!bRef || !aRef || bRef.recordSha256 !== p.beforeScan.recordSha256 || aRef.recordSha256 !== p.afterScan.recordSha256) {
      return { ok: false, reason: 'scan_anchor_mismatch' };
    }
  }
  return {
    ok: true, domain: p.domain, receiptId: p.receiptId,
    flips: p.flips, scoreDelta: p.scoreDelta, issuedAt: p.issuedAt,
  };
}

/** Recompute the whole issuer chain: sequential indexes, hash links,
 *  and every record's own receiptHash. Any stored edit breaks it. */
function verifyChain(records) {
  const list = Array.isArray(records) ? records : readReceipts();
  let prevHash = null;
  for (let i = 0; i < list.length; i += 1) {
    const p = list[i] && list[i].payload;
    if (!p) return { ok: false, reason: 'missing_payload', at: i };
    if (p.chainIndex !== i) return { ok: false, reason: 'chain_index_gap', at: i };
    if ((p.prevReceiptHash || null) !== prevHash) return { ok: false, reason: 'prev_hash_mismatch', at: i };
    if (receiptHashOf(p) !== p.receiptHash) return { ok: false, reason: 'receipt_hash_mismatch', at: i };
    prevHash = p.receiptHash;
  }
  return { ok: true, records: list.length };
}

/* ------------------------------------------------------------------ */
/* Public read surfaces.                                              */
/* ------------------------------------------------------------------ */

function publicDeltaReceipt(receiptId) {
  const id = String(receiptId || '').trim();
  if (!id) return null;
  const all = readReceipts();
  const record = all.find((r) => r && r.payload && r.payload.receiptId === id);
  if (!record) return null;
  const verification = verifyDeltaReceipt(record, { jwks: jwks() });
  return {
    ok: true,
    protocol: PROTOCOL,
    format: FORMAT,
    receipt: record,
    verification: {
      signature: verification.ok ? 'valid' : 'invalid',
      reason: verification.ok ? undefined : verification.reason,
      chain: verifyChain(all),
      method: 'Fetch ' + JWKS_URL + ', verify the Ed25519 signature over the canonical payload, recompute receiptHash, and follow prevReceiptHash to the previous receipt of this issuer.',
    },
    jwksUrl: JWKS_URL,
    dossierUrl: PUBLIC_ORIGIN + '/audit/' + record.payload.domain,
  };
}

function listForDomain(domain) {
  const d = normalizeDomain(domain);
  const all = d ? readReceipts().filter((r) => r && r.payload && r.payload.domain === d) : [];
  return {
    ok: true,
    protocol: PROTOCOL,
    format: FORMAT,
    domain: d,
    count: all.length,
    receipts: all.map((r) => ({
      receiptId: r.payload.receiptId,
      issuedAt: r.payload.issuedAt,
      source: r.payload.source,
      orderId: r.payload.orderId,
      flips: r.payload.flips,
      scoreBefore: r.payload.beforeScan ? r.payload.beforeScan.score : null,
      scoreAfter: r.payload.afterScan ? r.payload.afterScan.score : null,
      scoreDelta: r.payload.scoreDelta,
      verifyUrl: r.payload.verifyUrl,
    })),
    jwksUrl: JWKS_URL,
    note: 'An empty list means no measured fix has been receipted for this domain. Receipts are issued only on re-scan-measured flips — never on an install signal alone.',
  };
}

/** Minimal human verification page (served by the /api/proof-of-fix
 *  route when the client asks for HTML; the machine receipt is the
 *  canonical artefact). */
function renderVerifyPage(found) {
  const esc = (s) => String(s == null ? '' : s)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const r = (found && found.receipt) || {};
  const p = r.payload || {};
  const rows = (p.deltas || []).map((d) => '<tr><td>' + esc(d.check) + '</td><td>' + esc(d.before) + '</td><td>' + esc(d.after) + '</td></tr>').join('');
  const sig = found && found.verification ? found.verification.signature : 'unknown';
  return '<!doctype html>\n<html lang="en"><head><meta charset="utf-8">'
    + '<title>Proof-of-Fix Delta — ' + esc(p.domain) + ' — ZeusAI</title></head><body>'
    + '<h1>Signed Proof-of-Fix Delta Receipt</h1>'
    + '<p>Domain: <strong>' + esc(p.domain) + '</strong> · Receipt: <code>' + esc(p.receiptId) + '</code></p>'
    + '<p>Score: ' + esc(p.beforeScan && p.beforeScan.score) + ' → ' + esc(p.afterScan && p.afterScan.score)
    + ' · Signature: <strong>' + esc(sig) + '</strong> · Issued: ' + esc(p.issuedAt) + '</p>'
    + '<table border="1" cellspacing="0" cellpadding="4"><tr><th>Check</th><th>Before</th><th>After</th></tr>' + rows + '</table>'
    + '<p>Bundle manifest (sha256): <code>' + esc(p.bundle && p.bundle.manifestSha256) + '</code></p>'
    + '<p>Verify it yourself: fetch the machine receipt at this URL as JSON and the issuer key at '
    + '<a href="' + esc(JWKS_URL) + '">' + esc(JWKS_URL) + '</a>, then verify the Ed25519 signature '
    + 'over the canonical payload and follow <code>prevReceiptHash</code> back through the chain. '
    + 'Full public dossier: <a href="' + esc(PUBLIC_ORIGIN + '/audit/' + p.domain) + '">'
    + esc(PUBLIC_ORIGIN + '/audit/' + p.domain) + '</a>.</p>'
    + '</body></html>';
}

function status() {
  const all = readReceipts();
  return {
    ok: true,
    protocol: PROTOCOL,
    format: FORMAT,
    receipts: all.length,
    chain: verifyChain(all),
    jwksUrl: JWKS_URL,
    measuresCitations: false,
  };
}

module.exports = {
  PROTOCOL,
  FORMAT,
  PUBLIC_ORIGIN,
  JWKS_URL,
  normalizeDomain,
  checkStatusMap,
  computeDeltas,
  scanRef,
  receiptHashOf,
  issueDeltaReceipt,
  verifyDeltaReceipt,
  verifyChain,
  jwks,
  publicDeltaReceipt,
  listForDomain,
  renderVerifyPage,
  status,
  _storeDir: storeDir,
  _readReceipts: readReceipts,
};
