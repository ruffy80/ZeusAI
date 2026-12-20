'use strict';

const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

const STATE_DIR = process.env.SNM_STATE_DIR || '/opt/zeusai/state';
const PRIVATE_PATH = path.join(STATE_DIR, 'snm_private.key');
const PUBLIC_PATH = path.join(STATE_DIR, 'snm_public.key');

function ensureKeys() {
  if (fs.existsSync(PRIVATE_PATH) && fs.existsSync(PUBLIC_PATH)) return;
  fs.mkdirSync(STATE_DIR, { recursive: true });
  try { fs.chmodSync(STATE_DIR, 0o700); } catch (_) { /* best effort */ }
  const pair = crypto.generateKeyPairSync('ed25519');
  const pem = pair.privateKey.export({ type: 'pkcs8', format: 'pem' });
  const der = pair.publicKey.export({ type: 'spki', format: 'der' });
  fs.writeFileSync(PRIVATE_PATH, pem, { mode: 0o600 });
  try { fs.chmodSync(PRIVATE_PATH, 0o600); } catch (_) { /* best effort */ }
  fs.writeFileSync(PUBLIC_PATH, der);
}

function privateKey() {
  ensureKeys();
  return crypto.createPrivateKey(fs.readFileSync(PRIVATE_PATH, 'utf8'));
}

function publicKeyBase64() {
  ensureKeys();
  return fs.readFileSync(PUBLIC_PATH).toString('base64');
}

function canonical(value) {
  if (value === null || typeof value !== 'object') return JSON.stringify(value);
  if (Array.isArray(value)) return '[' + value.map(canonical).join(',') + ']';
  const keys = Object.keys(value).filter((key) => value[key] !== undefined).sort();
  return '{' + keys.map((key) => JSON.stringify(key) + ':' + canonical(value[key])).join(',') + '}';
}

function keyId(pubkeyB64) {
  return crypto.createHash('sha256').update(Buffer.from(String(pubkeyB64 || ''), 'base64')).digest('hex').slice(0, 16);
}

function trustedPublicKeys() {
  // Pinned server key + optional rotation allowlist (comma-separated
  // base64 SPKI DER) via SNM_TRUSTED_PUBKEYS. Embedded keys outside this
  // set are never trusted, however valid their signature is.
  const keys = [publicKeyBase64()];
  for (const k of String(process.env.SNM_TRUSTED_PUBKEYS || '').split(',').map((x) => x.trim()).filter(Boolean)) {
    if (!keys.includes(k)) keys.push(k);
  }
  return keys;
}

function timingSafeB64Equal(a, b) {
  try {
    const ba = Buffer.from(String(a || ''), 'base64');
    const bb = Buffer.from(String(b || ''), 'base64');
    return ba.length > 0 && ba.length === bb.length && crypto.timingSafeEqual(ba, bb);
  } catch (_) { return false; }
}

// Append-only hash-chained audit log for signing events (tamper-evident).
function appendAuditChain(event) {
  try {
    const file = path.join(STATE_DIR, 'audit-chain.jsonl');
    let prev = 'genesis';
    try {
      const lines = fs.readFileSync(file, 'utf8').split('\n').filter(Boolean);
      if (lines.length) prev = JSON.parse(lines[lines.length - 1]).hash || prev;
    } catch (_) {}
    const entry = { at: new Date().toISOString(), prev, ...event };
    entry.hash = crypto.createHash('sha256').update(prev + canonical(entry)).digest('hex');
    fs.mkdirSync(STATE_DIR, { recursive: true });
    fs.appendFileSync(file, JSON.stringify(entry) + '\n');
    return entry.hash;
  } catch (_) { return null; }
}

function signContract(payload) {
  const body = Buffer.from(canonical(payload));
  appendAuditChain({ event: 'sign', type: (payload && payload.type) || null, payloadHash: crypto.createHash('sha256').update(body).digest('hex') });
  const signature = crypto.sign(null, body, privateKey()).toString('base64');
  const pubkey = publicKeyBase64();
  return {
    payload,
    signature,
    pubkey,
    kid: keyId(pubkey),
    signed_at: new Date().toISOString(),
  };
}

function verifyContract(signed) {
  if (!signed || !signed.payload || !signed.signature || !signed.pubkey) return false;
  try {
    // Pin to the server public key (or rotation allowlist): a foreign
    // keypair must not be able to mint "valid" contracts/receipts.
    const trusted = trustedPublicKeys().some((k) => timingSafeB64Equal(k, signed.pubkey));
    if (!trusted) return false;
    if (signed.kid && signed.kid !== keyId(signed.pubkey)) return false;
    const nowSec = Math.floor(Date.now() / 1000);
    const p = signed.payload;
    if (p.exp != null && !(Number(p.exp) > nowSec)) return false;
    if (p.iat != null && Number(p.iat) > nowSec + 300) return false;
    if (p.issuedAt && Date.parse(p.issuedAt) > Date.now() + 5 * 60 * 1000) return false;
    const key = crypto.createPublicKey({
      key: Buffer.from(signed.pubkey, 'base64'),
      type: 'spki',
      format: 'der',
    });
    return crypto.verify(null, Buffer.from(canonical(signed.payload)), key, Buffer.from(signed.signature, 'base64'));
  } catch (_) {
    return false;
  }
}

module.exports = {
  canonical,
  signContract,
  verifyContract,
  publicKeyBase64,
  keyId,
  trustedPublicKeys,
  appendAuditChain,
  PRIVATE_PATH,
  PUBLIC_PATH,
};
