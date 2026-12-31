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
//
// WP-105b: the previous implementation re-read and re-parsed the WHOLE
// audit-chain.jsonl on every appendAuditChain call to find the last hash —
// O(chain length) of blocking I/O per signature, on an unbounded file, and
// signContract runs on hot paths (every ACME scan signs its payload). The
// tail cache below keeps only { size, mtimeMs, readUpto, partialBytes,
// lastHash }: one stat per call, and on growth only the appended bytes are
// read to find the new last line — the same stat-signature + delta pattern
// as JSONL-STORE/1.0 (backend/lib/jsonl-store), kept dependency-free here
// because this file is mirrored across two trees. Truncation or a same-size
// rewrite forces one full rescan. Semantics are unchanged: `prev` is the
// hash of the last complete line on disk at call time (or 'genesis' when
// that line has no hash / is unparseable / the file is absent), whoever
// appended it.
const _chainTail = { size: 0, mtimeMs: null, readUpto: 0, partialBytes: Buffer.alloc(0), lastHash: 'genesis' };

function _chainLastHash(file) {
  let st;
  try {
    st = fs.statSync(file);
  } catch (_) {
    _chainTail.size = 0; _chainTail.mtimeMs = null; _chainTail.readUpto = 0;
    _chainTail.partialBytes = Buffer.alloc(0); _chainTail.lastHash = 'genesis';
    return _chainTail.lastHash;
  }
  if (st.size === _chainTail.readUpto && _chainTail.mtimeMs === st.mtimeMs && _chainTail.readUpto > 0) {
    return _chainTail.lastHash;
  }
  let start = _chainTail.readUpto;
  if (st.size < start || (st.size === start && _chainTail.mtimeMs !== null && _chainTail.mtimeMs !== st.mtimeMs)) {
    // Truncated / rotated / rewritten in place: one full rescan.
    start = 0; _chainTail.partialBytes = Buffer.alloc(0); _chainTail.lastHash = 'genesis';
  }
  if (st.size > start) {
    const len = st.size - start;
    const buf = Buffer.alloc(len);
    const fd = fs.openSync(file, 'r');
    try { fs.readSync(fd, buf, 0, len, start); } finally { fs.closeSync(fd); }
    // Decode only up to the last newline so a UTF-8 character or a line
    // split across two appends is never corrupted; the tail stays buffered.
    const data = Buffer.concat([_chainTail.partialBytes, buf]);
    const lastNl = data.lastIndexOf(0x0a);
    if (lastNl >= 0) {
      _chainTail.partialBytes = data.subarray(lastNl + 1);
      const text = data.subarray(0, lastNl).toString('utf8');
      let candidate = _chainTail.lastHash;
      for (const line of text.split('\n')) {
        if (!line) continue; // matches the old filter(Boolean): only '' is skipped
        try { candidate = JSON.parse(line).hash || 'genesis'; } catch (_) { candidate = 'genesis'; }
      }
      _chainTail.lastHash = candidate;
    } else {
      _chainTail.partialBytes = data;
    }
    _chainTail.readUpto = st.size;
  }
  _chainTail.size = st.size;
  _chainTail.mtimeMs = st.mtimeMs;
  return _chainTail.lastHash;
}

function appendAuditChain(event) {
  try {
    const file = path.join(STATE_DIR, 'audit-chain.jsonl');
    const prev = _chainLastHash(file);
    const entry = { at: new Date().toISOString(), prev, ...event };
    entry.hash = crypto.createHash('sha256').update(prev + canonical(entry)).digest('hex');
    fs.mkdirSync(STATE_DIR, { recursive: true });
    const hadPartial = _chainTail.partialBytes.length > 0;
    fs.appendFileSync(file, JSON.stringify(entry) + '\n');
    if (!hadPartial) {
      // Our own append is the last complete line on disk: advance the tail
      // cache so the next call is a stat-only hit.
      try {
        const st = fs.statSync(file);
        _chainTail.size = st.size; _chainTail.mtimeMs = st.mtimeMs; _chainTail.readUpto = st.size;
        _chainTail.partialBytes = Buffer.alloc(0); _chainTail.lastHash = entry.hash;
      } catch (_) { /* next call re-derives from disk */ }
    }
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
